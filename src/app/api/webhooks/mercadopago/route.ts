import { type NextRequest } from "next/server";
import type { OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { extractClientIp } from "@/lib/security/rate-limit";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";
import { getPaymentGateway } from "@/server/gateways/payment-gateway";
import { releaseOrderStockIdempotent } from "@/server/services/inventory-service";
import { emitPlatformNotification } from "@/server/services/notification-service";

interface WebhookPayload {
  id?: string | number;
  action?: string;
  type?: string;
  topic?: string;
  data?: {
    id?: string | number;
  };
}

function mapStatusToOrder(paymentStatus: PaymentStatus): OrderStatus {
  switch (paymentStatus) {
    case "APPROVED":
      return "PAID";
    case "REJECTED":
    case "CANCELLED":
    case "EXPIRED":
      return "CANCELLED";
    case "REFUNDED":
    case "CHARGED_BACK":
      return "REFUNDED";
    default:
      return "PENDING_PAYMENT";
  }
}

export async function handlePaymentWebhookRequest(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const ip = extractClientIp(request.headers);
  const xSignature = request.headers.get("x-signature");
  const xRequestId = request.headers.get("x-request-id");
  const gateway = getPaymentGateway();

  let payload: WebhookPayload = {};
  try {
    payload = (await request.json()) as WebhookPayload;
  } catch {
    return secureJsonResponse({ error: "Corpo JSON do webhook inválido." }, { status: 400, requestId });
  }

  const queryResourceId =
    request.nextUrl.searchParams.get("data.id") ??
    request.nextUrl.searchParams.get("id");
  const bodyResourceId = payload.data?.id !== undefined ? String(payload.data.id) : null;
  const resourceId = queryResourceId ?? bodyResourceId;

  const verification = gateway.verifyWebhookSignature({
    signatureHeader: xSignature,
    requestIdHeader: xRequestId,
    resourceId,
  });

  if (!verification.valid || !resourceId) {
    await recordAuditLog({
      action: "WEBHOOK_SIGNATURE_REJECTED",
      severity: "CRITICAL",
      entityType: "WebhookEvent",
      entityId: resourceId ?? "unknown",
      ipAddress: ip,
      requestId: xRequestId ?? requestId,
      metadata: { reason: verification.reason ?? "missing_resource_id" },
    });

    return secureJsonResponse(
      { error: verification.reason ?? "Assinatura HMAC-SHA256 do webhook inválida." },
      { status: 401, requestId }
    );
  }

  const topic = String(payload.action ?? payload.type ?? payload.topic ?? "payment");
  const externalEventId =
    payload.id !== undefined
      ? `evt_${gateway.provider}_${payload.id}`
      : `evt_${gateway.provider}_${topic}_${resourceId}_${xRequestId ?? verification.timestamp}`;

  try {
    const existingEvent = await prisma.webhookEvent.findUnique({
      where: { externalEventId },
    });

    if (existingEvent && existingEvent.status === "PROCESSED") {
      return secureJsonResponse({ received: true, idempotentReplay: true }, { requestId });
    }

    const sanitizedPayload: Prisma.InputJsonObject = {
      externalEventId,
      topic,
      resourceId,
    };

    const webhookRecord =
      existingEvent ??
      (await prisma.webhookEvent.create({
        data: {
          gatewayProvider: gateway.provider,
          externalEventId,
          requestIdHeader: xRequestId,
          resourceId,
          topic,
          signatureValid: true,
          status: "RECEIVED",
          sanitizedPayload,
        },
      }));

    if (!topic.toLowerCase().includes("payment")) {
      await prisma.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: { status: "IGNORED", processedAt: new Date() },
      });
      return secureJsonResponse({ received: true, ignoredTopic: topic }, { requestId });
    }

    const authoritativeTx = await gateway.fetchTransaction(resourceId);
    const localTx = await prisma.paymentTransaction.findFirst({
      where: {
        OR: [
          { gatewayTransactionId: authoritativeTx.gatewayTransactionId },
          ...(authoritativeTx.externalReference
            ? [{ order: { orderNumber: authoritativeTx.externalReference } }]
            : []),
        ],
      },
      include: {
        order: {
          include: { user: true },
        },
      },
    });

    if (!localTx) {
      await prisma.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: {
          status: "IGNORED",
          errorMessage: "Transação local correspondente não localizada.",
          processedAt: new Date(),
        },
      });
      return secureJsonResponse({ received: true, matched: false }, { requestId });
    }

    if (
      authoritativeTx.amountInCents > 0 &&
      Math.abs(authoritativeTx.amountInCents - localTx.amountInCents) > 1
    ) {
      await recordAuditLog({
        userId: localTx.order.userId,
        action: "SECURITY_VIOLATION_BLOCKED",
        severity: "CRITICAL",
        entityType: "PaymentTransaction",
        entityId: localTx.id,
        ipAddress: ip,
        requestId,
        metadata: {
          reason: "AMOUNT_MISMATCH_ON_WEBHOOK",
          expectedCents: localTx.amountInCents,
          gatewayCents: authoritativeTx.amountInCents,
        },
      });

      await prisma.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: {
          transactionId: localTx.id,
          status: "FAILED",
          errorMessage: "Divergência de valor entre pedido e transação no gateway.",
          processedAt: new Date(),
        },
      });
      return secureJsonResponse({ error: "Divergência de valor detectada." }, { status: 400, requestId });
    }

    const mappedOrderStatus = mapStatusToOrder(authoritativeTx.status);
    const now = new Date();

    const terminalFulfillment =
      localTx.order.status === "PREPARING_SHIPMENT" ||
      localTx.order.status === "SHIPPED" ||
      localTx.order.status === "DELIVERED";

    const targetOrderStatus =
      terminalFulfillment && mappedOrderStatus === "PAID"
        ? localTx.order.status
        : mappedOrderStatus;

    await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: localTx.id },
        data: {
          gatewayTransactionId: authoritativeTx.gatewayTransactionId,
          status: authoritativeTx.status,
          gatewayRawStatus: authoritativeTx.rawStatus,
          gatewayStatusDetail: authoritativeTx.statusDetail,
          approvedAt:
            authoritativeTx.status === "APPROVED"
              ? localTx.approvedAt ?? now
              : localTx.approvedAt,
          refundedAt:
            authoritativeTx.status === "REFUNDED"
              ? localTx.refundedAt ?? now
              : localTx.refundedAt,
        },
      });

      if (targetOrderStatus === "CANCELLED" || targetOrderStatus === "REFUNDED") {
        await releaseOrderStockIdempotent({
          tx,
          orderId: localTx.order.id,
          reason: `Webhook ${authoritativeTx.status}`,
          requestId,
        });
      }

      if (targetOrderStatus !== localTx.order.status) {
        await tx.orderTimelineEvent.create({
          data: {
            orderId: localTx.order.id,
            fromStatus: localTx.order.status,
            toStatus: targetOrderStatus,
            title:
              targetOrderStatus === "PAID"
                ? "Pagamento confirmado via Webhook Oficial"
                : `Status atualizado para ${targetOrderStatus}`,
          },
        });
      }

      await tx.order.update({
        where: { id: localTx.order.id },
        data: {
          status: targetOrderStatus,
          paidAt: targetOrderStatus === "PAID" ? localTx.order.paidAt ?? now : localTx.order.paidAt,
          cancelledAt:
            targetOrderStatus === "CANCELLED"
              ? localTx.order.cancelledAt ?? now
              : localTx.order.cancelledAt,
        },
      });

      await tx.webhookEvent.update({
        where: { id: webhookRecord.id },
        data: {
          transactionId: localTx.id,
          status: "PROCESSED",
          processedAt: now,
        },
      });
    });

    if (targetOrderStatus === "PAID" && localTx.order.status !== "PAID") {
      await emitPlatformNotification({
        userId: localTx.order.userId,
        userEmail: localTx.order.user.email,
        userPhone: localTx.order.user.phone,
        orderId: localTx.order.id,
        type: "PAYMENT_CONFIRMED",
        title: `Pagamento aprovado — Pedido #${localTx.order.orderNumber}`,
        body: "Recebemos a confirmação do seu pagamento! Seu pedido seguiu para separação em Garibaldi/RS.",
        actionUrl: "/conta",
        idempotencyKey: `notif:payment_confirmed:${localTx.order.id}`,
      });
    }

    await recordAuditLog({
      userId: localTx.order.userId,
      action: "PAYMENT_STATUS_CHANGED",
      severity: "INFO",
      entityType: "Order",
      entityId: localTx.order.id,
      ipAddress: ip,
      requestId,
      metadata: {
        orderNumber: localTx.order.orderNumber,
        gatewayTransactionId: authoritativeTx.gatewayTransactionId,
        newPaymentStatus: authoritativeTx.status,
        newOrderStatus: targetOrderStatus,
      },
    });

    return secureJsonResponse({ received: true, processed: true }, { requestId });
  } catch {
    return secureJsonResponse({ error: "Erro interno ao processar webhook." }, { status: 500, requestId });
  }
}

export async function POST(request: NextRequest) {
  return handlePaymentWebhookRequest(request);
}
