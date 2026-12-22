import { type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { secureJsonResponse } from "@/lib/security/session";
import { operatorFulfillmentActionSchema } from "@/lib/validators/schemas";
import { requireRole } from "@/server/security/rbac";
import { emitPlatformNotification } from "@/server/services/notification-service";
import {
  assertOrderStateTransition,
  OrderStateViolationError,
} from "@/server/services/order-state-machine";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const auth = await requireRole(request, ["OPERATOR", "ADMIN"]);
  if (!auth.ok) return auth.response;

  const { orderId } = await context.params;
  const ip = extractClientIp(request.headers);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse(
      { error: "JSON inválido." },
      { status: 400, requestId: auth.requestId }
    );
  }

  const parsed = operatorFulfillmentActionSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Parâmetros operacionais inválidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId: auth.requestId }
    );
  }

  const input = parsed.data;

  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        user: { select: { id: true, email: true, phone: true } },
        paymentProofs: { orderBy: { createdAt: "desc" }, take: 1 },
        addressChangeRequests: {
          where: { status: "PENDING_REVIEW" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!order) {
      return secureJsonResponse(
        { error: "Pedido não encontrado." },
        { status: 404, requestId: auth.requestId }
      );
    }

    const now = new Date();

    // 1. Aprovar Comprovante Manual -> PAID
    if (input.action === "APPROVE_PROOF") {
      assertOrderStateTransition({
        actor: auth.claims.role,
        fromStatus: order.status,
        toStatus: "PAID",
        isOrderOwner: false,
      });

      const targetProofId = input.proofId ?? order.paymentProofs[0]?.id;
      await prisma.$transaction(async (tx) => {
        if (targetProofId) {
          await tx.paymentProofSubmission.update({
            where: { id: targetProofId },
            data: {
              status: "APPROVED",
              reviewedById: auth.claims.sub,
              reviewedAt: now,
            },
          });
        }
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "PAID",
            proofStatus: "APPROVED",
            paidAt: order.paidAt ?? now,
          },
        });
        await tx.orderTimelineEvent.create({
          data: {
            orderId: order.id,
            actorId: auth.claims.sub,
            fromStatus: order.status,
            toStatus: "PAID",
            title: "Comprovante aprovado pela equipe operacional",
          },
        });
      });

      await emitPlatformNotification({
        userId: order.userId,
        userEmail: order.user.email,
        userPhone: order.user.phone,
        orderId: order.id,
        type: "PAYMENT_CONFIRMED",
        title: `Comprovante aprovado — Pedido #${order.orderNumber}`,
        body: "Seu pagamento foi validado! Iniciaremos a separação dos potes em Garibaldi/RS.",
        actionUrl: "/conta",
        idempotencyKey: `notif:proof_approved:${order.id}:${now.getTime()}`,
      });

      await recordAuditLog({
        userId: auth.claims.sub,
        action: "PAYMENT_PROOF_REVIEWED",
        severity: "INFO",
        entityType: "Order",
        entityId: order.id,
        ipAddress: ip,
        requestId: auth.requestId,
        metadata: { orderNumber: order.orderNumber, decision: "APPROVED" },
      });

      return secureJsonResponse(
        { message: "Comprovante aprovado e pedido liberado para expedição (PAID)." },
        { requestId: auth.requestId }
      );
    }

    // 2. Rejeitar Comprovante Manual -> volta para PENDING_PAYMENT
    if (input.action === "REJECT_PROOF") {
      if (!input.reason || input.reason.length < 4) {
        return secureJsonResponse(
          { error: "Informe o motivo da recusa do comprovante." },
          { status: 422, requestId: auth.requestId }
        );
      }

      assertOrderStateTransition({
        actor: auth.claims.role,
        fromStatus: order.status,
        toStatus: "PENDING_PAYMENT",
        isOrderOwner: false,
      });

      const targetProofId = input.proofId ?? order.paymentProofs[0]?.id;
      await prisma.$transaction(async (tx) => {
        if (targetProofId) {
          await tx.paymentProofSubmission.update({
            where: { id: targetProofId },
            data: {
              status: "REJECTED",
              rejectionReason: input.reason,
              reviewedById: auth.claims.sub,
              reviewedAt: now,
            },
          });
        }
        await tx.order.update({
          where: { id: order.id },
          data: {
            status: "PENDING_PAYMENT",
            proofStatus: "REJECTED",
          },
        });
        await tx.orderTimelineEvent.create({
          data: {
            orderId: order.id,
            actorId: auth.claims.sub,
            fromStatus: order.status,
            toStatus: "PENDING_PAYMENT",
            title: "Comprovante recusado — aguardando reenvio",
            description: input.reason,
          },
        });
      });

      await emitPlatformNotification({
        userId: order.userId,
        userEmail: order.user.email,
        userPhone: order.user.phone,
        orderId: order.id,
        type: "DOCUMENT_REVIEWED",
        title: `Comprovante precisa de revisão — #${order.orderNumber}`,
        body: `Motivo: ${input.reason}. Você pode enviar um novo arquivo na área Minha Conta.`,
        actionUrl: "/conta",
        idempotencyKey: `notif:proof_rejected:${order.id}:${now.getTime()}`,
      });

      await recordAuditLog({
        userId: auth.claims.sub,
        action: "PAYMENT_PROOF_REVIEWED",
        severity: "WARNING",
        entityType: "Order",
        entityId: order.id,
        ipAddress: ip,
        requestId: auth.requestId,
        metadata: { orderNumber: order.orderNumber, decision: "REJECTED", reason: input.reason },
      });

      return secureJsonResponse(
        { message: "Comprovante recusado e cliente notificado." },
        { requestId: auth.requestId }
      );
    }

    // 3. Revisão de Mudança de Endereço com Diferença Regional
    if (
      input.action === "APPROVE_ADDRESS_CHANGE" ||
      input.action === "REJECT_ADDRESS_CHANGE"
    ) {
      const addrReq =
        (input.addressRequestId
          ? await prisma.orderAddressChangeRequest.findUnique({
              where: { id: input.addressRequestId },
            })
          : order.addressChangeRequests[0]) ?? null;

      if (!addrReq || addrReq.orderId !== order.id) {
        return secureJsonResponse(
          { error: "Solicitação pendente de endereço não encontrada." },
          { status: 404, requestId: auth.requestId }
        );
      }

      const approved = input.action === "APPROVE_ADDRESS_CHANGE";
      await prisma.$transaction(async (tx) => {
        await tx.orderAddressChangeRequest.update({
          where: { id: addrReq.id },
          data: {
            status: approved ? "APPROVED" : "REJECTED",
            reviewedById: auth.claims.sub,
            reviewReason: input.reason ?? null,
            reviewedAt: now,
          },
        });

        if (approved) {
          await tx.order.update({
            where: { id: order.id },
            data: {
              shippingAddressSnapshot:
                addrReq.requestedAddressSnapshot as Prisma.InputJsonValue,
              deliveryNotes: addrReq.requestedDeliveryNotes ?? order.deliveryNotes,
              addressConfirmedAt: now,
            },
          });
        }
      });

      await emitPlatformNotification({
        userId: order.userId,
        userEmail: order.user.email,
        userPhone: order.user.phone,
        orderId: order.id,
        type: "ADDRESS_CHANGE_REVIEWED",
        title: approved
          ? `Novo endereço aprovado — #${order.orderNumber}`
          : `Alteração de endereço não aprovada — #${order.orderNumber}`,
        body: approved
          ? "Seu endereço atualizado já está confirmado na expedição."
          : input.reason ?? "Entre em contato com nosso atendimento para suporte.",
        actionUrl: "/conta",
        idempotencyKey: `notif:addr_rev:${addrReq.id}:${approved}`,
      });

      await recordAuditLog({
        userId: auth.claims.sub,
        action: "ORDER_ADDRESS_CHANGE_REVIEWED",
        severity: "INFO",
        entityType: "OrderAddressChangeRequest",
        entityId: addrReq.id,
        ipAddress: ip,
        requestId: auth.requestId,
        metadata: { orderNumber: order.orderNumber, approved },
      });

      return secureJsonResponse(
        { message: approved ? "Novo endereço aplicado ao pedido." : "Solicitação recusada." },
        { requestId: auth.requestId }
      );
    }

    // 4. Iniciar Separação Física -> PREPARING_SHIPMENT
    if (input.action === "START_PREPARING") {
      assertOrderStateTransition({
        actor: auth.claims.role,
        fromStatus: order.status,
        toStatus: "PREPARING_SHIPMENT",
        isOrderOwner: false,
      });

      await prisma.$transaction([
        prisma.order.update({
          where: { id: order.id },
          data: {
            status: "PREPARING_SHIPMENT",
            preparingAt: now,
            ...(input.invoiceNumber ? { invoiceNumber: input.invoiceNumber } : {}),
            ...(input.invoiceKey ? { invoiceKey: input.invoiceKey } : {}),
          },
        }),
        prisma.orderTimelineEvent.create({
          data: {
            orderId: order.id,
            actorId: auth.claims.sub,
            fromStatus: order.status,
            toStatus: "PREPARING_SHIPMENT",
            title: "Em separação na expedição Garibaldi/RS",
          },
        }),
      ]);

      await emitPlatformNotification({
        userId: order.userId,
        userEmail: order.user.email,
        userPhone: order.user.phone,
        orderId: order.id,
        type: "PREPARING_SHIPMENT",
        title: `Separando seus potes — Pedido #${order.orderNumber}`,
        body: "Sua caixa está sendo embalada com todo cuidado na nossa fábrica em Garibaldi/RS!",
        actionUrl: "/conta",
        idempotencyKey: `notif:preparing:${order.id}`,
      });

      await recordAuditLog({
        userId: auth.claims.sub,
        action: "ORDER_PREPARING_SHIPMENT",
        severity: "INFO",
        entityType: "Order",
        entityId: order.id,
        ipAddress: ip,
        requestId: auth.requestId,
        metadata: { orderNumber: order.orderNumber },
      });

      return secureJsonResponse(
        { message: "Pedido movido para separação (PREPARING_SHIPMENT)." },
        { requestId: auth.requestId }
      );
    }

    // 5. Ação Oficial: "Marcar como enviado" -> SHIPPED (com Transportadora, Rastreio e AuditLog)
    if (input.action === "MARK_SHIPPED") {
      if (!input.carrierName || !input.trackingCode) {
        return secureJsonResponse(
          { error: "Informe a transportadora e o código de rastreio antes de marcar como enviado." },
          { status: 422, requestId: auth.requestId }
        );
      }

      assertOrderStateTransition({
        actor: auth.claims.role,
        fromStatus: order.status,
        toStatus: "SHIPPED",
        isOrderOwner: false,
      });

      await prisma.$transaction([
        prisma.order.update({
          where: { id: order.id },
          data: {
            status: "SHIPPED",
            carrierName: input.carrierName,
            trackingCode: input.trackingCode,
            trackingUrl: input.trackingUrl || null,
            ...(input.invoiceNumber ? { invoiceNumber: input.invoiceNumber } : {}),
            ...(input.invoiceKey ? { invoiceKey: input.invoiceKey } : {}),
            dispatchedById: auth.claims.sub,
            shippedAt: now,
          },
        }),
        prisma.orderTimelineEvent.create({
          data: {
            orderId: order.id,
            actorId: auth.claims.sub,
            fromStatus: order.status,
            toStatus: "SHIPPED",
            title: `Pedido enviado via ${input.carrierName}`,
            description: `Código de rastreio: ${input.trackingCode}`,
          },
        }),
      ]);

      await emitPlatformNotification({
        userId: order.userId,
        userEmail: order.user.email,
        userPhone: order.user.phone,
        orderId: order.id,
        type: "SHIPPED",
        title: `Seu pedido #${order.orderNumber} está a caminho!`,
        body: `Enviado por ${input.carrierName} — Rastreio: ${input.trackingCode}.`,
        actionUrl: "/conta",
        idempotencyKey: `notif:shipped:${order.id}`,
      });

      await recordAuditLog({
        userId: auth.claims.sub,
        action: "ORDER_MARKED_SHIPPED",
        severity: "INFO",
        entityType: "Order",
        entityId: order.id,
        ipAddress: ip,
        requestId: auth.requestId,
        metadata: {
          orderNumber: order.orderNumber,
          carrierName: input.carrierName,
          trackingCode: input.trackingCode,
        },
      });

      return secureJsonResponse(
        { message: "Pedido marcado como enviado com sucesso e cliente notificado!" },
        { requestId: auth.requestId }
      );
    }

    return secureJsonResponse({ error: "Ação não suportada." }, { status: 400, requestId: auth.requestId });
  } catch (err) {
    if (err instanceof OrderStateViolationError) {
      return secureJsonResponse(
        { error: err.message },
        { status: err.statusCode, requestId: auth.requestId }
      );
    }
    return secureJsonResponse(
      { error: "Erro ao executar ação de expedição." },
      { status: 500, requestId: auth.requestId }
    );
  }
}
