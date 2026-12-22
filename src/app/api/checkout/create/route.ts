import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import type { OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import {
  CheckoutBusinessError,
  computeAuthoritativeOrderBreakdown,
} from "@/lib/checkout/pricing";
import { prisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { MercadoPagoApiError } from "@/lib/mercadopago/client";
import { recordAuditLog } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import {
  assertNoRawCardData,
  PciSecurityViolationError,
} from "@/lib/security/pci-guard";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { checkoutCreateSchema } from "@/lib/validators/schemas";
import {
  getPaymentGateway,
  type GatewayChargeOutput,
} from "@/server/gateways/payment-gateway";
import { createRequestLogger } from "@/server/infra/logger";
import {
  acquireIdempotencyLock,
  releaseIdempotencyLock,
} from "@/server/infra/redis";
import {
  releaseOrderStockIdempotent,
  reserveStockWithRowLock,
} from "@/server/services/inventory-service";
import { emitPlatformNotification } from "@/server/services/notification-service";

const ENDPOINT_ID = "POST:/api/checkout/create";

function generateOrderNumber(): string {
  const now = new Date();
  const ymd = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(
    now.getUTCDate()
  ).padStart(2, "0")}`;
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `CV-${ymd}-${suffix}`;
}

function mapPaymentToOrderStatus(paymentStatus: PaymentStatus): OrderStatus {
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

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const reqLog = createRequestLogger(requestId, { endpoint: ENDPOINT_ID });

  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse(
      { error: "Autentique-se na sua conta Cultivida para finalizar o pedido." },
      { status: 401, requestId }
    );
  }

  const idempotencyKey = (
    request.headers.get("x-idempotency-key") ?? request.headers.get("idempotency-key")
  )?.trim();

  if (!idempotencyKey || idempotencyKey.length < 16 || idempotencyKey.length > 128) {
    return secureJsonResponse(
      {
        error:
          "Cabeçalho Idempotency-Key válido (mínimo 16 caracteres) é obrigatório para processar pagamentos.",
      },
      { status: 400, requestId }
    );
  }

  const env = getServerEnv();
  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent");

  const rl = checkRateLimit({
    key: `checkout:create:${claims.sub}`,
    limit: env.RATE_LIMIT_CHECKOUT_MAX,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });

  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitas tentativas de pagamento em sequência. Aguarde alguns instantes." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) }, requestId }
    );
  }

  let rawBodyText: string;
  let rawBody: unknown;
  try {
    rawBodyText = await request.text();
    rawBody = JSON.parse(rawBodyText);
  } catch {
    return secureJsonResponse({ error: "Payload JSON inválido." }, { status: 400, requestId });
  }

  try {
    assertNoRawCardData(rawBody);
  } catch (err) {
    if (err instanceof PciSecurityViolationError) {
      await recordAuditLog({
        userId: claims.sub,
        action: "SECURITY_VIOLATION_BLOCKED",
        severity: "CRITICAL",
        entityType: "Checkout",
        ipAddress: ip,
        userAgent,
        requestId,
        metadata: { field: err.violationField, reason: "RAW_CARD_DATA_IN_CHECKOUT" },
      });
      return secureJsonResponse(
        {
          error:
            "Pagamento bloqueado por conformidade PCI-DSS: envie apenas o token seguro gerado no cliente.",
        },
        { status: 400, requestId }
      );
    }
    throw err;
  }

  const parsed = checkoutCreateSchema.safeParse(rawBody);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Revise os dados do checkout.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  const input = parsed.data;
  const requestHash = sha256Hex(rawBodyText);
  const lockToken = crypto.randomUUID();
  const lockKey = `idem:${claims.sub}:${idempotencyKey}`;

  const acquired = await acquireIdempotencyLock(lockKey, lockToken, 60_000);
  if (!acquired) {
    return secureJsonResponse(
      { error: "Este pagamento já está sendo processado. Aguarde a confirmação." },
      { status: 409, requestId }
    );
  }

  try {
    const existingIdem = await prisma.idempotencyKey.findUnique({
      where: {
        userId_endpoint_key: {
          userId: claims.sub,
          endpoint: ENDPOINT_ID,
          key: idempotencyKey,
        },
      },
    });

    if (existingIdem) {
      if (existingIdem.requestHash !== requestHash) {
        return secureJsonResponse(
          {
            error:
              "Conflito de idempotência: esta Idempotency-Key já foi utilizada com parâmetros diferentes.",
          },
          { status: 409, requestId }
        );
      }

      if (existingIdem.completedAt && existingIdem.responseBody) {
        return secureJsonResponse(existingIdem.responseBody, {
          status: existingIdem.responseStatus ?? 200,
          headers: { "X-Idempotent-Replay": "true" },
          requestId,
        });
      }
    } else {
      await prisma.idempotencyKey.create({
        data: {
          key: idempotencyKey,
          userId: claims.sub,
          endpoint: ENDPOINT_ID,
          requestHash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
    }

    const qtyByVariant = new Map<string, number>();
    for (const item of input.items) {
      qtyByVariant.set(item.variantId, (qtyByVariant.get(item.variantId) ?? 0) + item.quantity);
    }
    const variantIds = Array.from(qtyByVariant.keys());
    const gateway = getPaymentGateway();

    // Transação ACID com SELECT ... FOR UPDATE para evitar venda sem saldo
    const prepared = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { id: claims.sub } });
      if (!user || user.status === "SUSPENDED") {
        throw new CheckoutBusinessError("USER_INVALID", "Conta indisponível para compras.");
      }

      const address = await tx.address.findFirst({
        where: { id: input.addressId, userId: user.id },
      });
      if (!address) {
        throw new CheckoutBusinessError("ADDRESS_NOT_FOUND", "Endereço de entrega não encontrado.");
      }

      const dbVariants = await tx.productVariant.findMany({
        where: { id: { in: variantIds }, isActive: true },
        include: { product: true },
      });

      const variantMap = new Map(dbVariants.map((v) => [v.id, v]));
      const authoritativeItems = variantIds.map((vid) => {
        const found = variantMap.get(vid);
        const qty = qtyByVariant.get(vid) ?? 0;
        if (!found || !found.product.isActive) {
          throw new CheckoutBusinessError(
            "PRODUCT_UNAVAILABLE",
            "Um dos produtos do carrinho está indisponível."
          );
        }
        return {
          variantId: found.id,
          productId: found.productId,
          productName: found.product.name,
          variantLabel: found.label,
          sku: found.sku,
          imageUrl: found.product.mainImageUrl,
          unitPriceInCents: found.priceInCents,
          stockQuantity: found.stockQuantity,
          weightGrams: found.weightGrams,
          requestedQuantity: qty,
        };
      });

      const couponCode = input.couponCode || undefined;
      const coupon = couponCode
        ? await tx.coupon.findUnique({ where: { code: couponCode } })
        : null;

      const breakdown = computeAuthoritativeOrderBreakdown({
        items: authoritativeItems,
        coupon,
        requestedCouponCode: couponCode,
        cep: address.cep,
        paymentChannel: input.paymentMethod,
      });

      if (couponCode && breakdown.couponError) {
        throw new CheckoutBusinessError("COUPON_INVALID", breakdown.couponError);
      }

      // Lock pessimista SELECT ... FOR UPDATE + baixa de estoque + StockMovement
      await reserveStockWithRowLock({
        tx,
        lines: breakdown.lines.map((l) => ({
          variantId: l.variantId,
          productName: l.productName,
          variantLabel: l.variantLabel,
          quantity: l.quantity,
        })),
        requestId,
      });

      if (coupon && breakdown.appliedCouponCode) {
        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      const orderNumber = generateOrderNumber();
      const addressSnapshot: Prisma.InputJsonObject = {
        label: address.label,
        recipientName: address.recipientName,
        cep: address.cep,
        street: address.street,
        number: address.number,
        complement: address.complement,
        neighborhood: address.neighborhood,
        city: address.city,
        state: address.state,
      };

      const order = await tx.order.create({
        data: {
          orderNumber,
          userId: user.id,
          shippingAddressId: address.id,
          shippingAddressSnapshot: addressSnapshot,
          deliveryNotes: input.notes ?? null,
          couponId: coupon && breakdown.appliedCouponCode ? coupon.id : null,
          couponCodeSnapshot: breakdown.appliedCouponCode,
          paymentChannel: input.paymentMethod,
          subtotalInCents: breakdown.subtotalInCents,
          couponDiscountInCents: breakdown.couponDiscountInCents,
          pixDiscountInCents: breakdown.pixDiscountInCents,
          shippingInCents: breakdown.shippingInCents,
          totalInCents: breakdown.totalInCents,
          shippingService: breakdown.shippingService,
          estimatedDeliveryDays: breakdown.estimatedDeliveryDays,
          status: "PENDING_PAYMENT",
          idempotencyKey,
          items: {
            create: breakdown.lines.map((line) => ({
              productId: line.productId,
              variantId: line.variantId,
              productNameSnapshot: line.productName,
              variantLabelSnapshot: line.variantLabel,
              skuSnapshot: line.sku,
              imageUrlSnapshot: line.imageUrl,
              unitPriceInCents: line.unitPriceInCents,
              quantity: line.quantity,
              lineTotalInCents: line.lineTotalInCents,
            })),
          },
          timelineEvents: {
            create: {
              actorId: user.id,
              toStatus: "PENDING_PAYMENT",
              title: "Pedido criado com reserva de estoque",
              description: `Canal escolhido: ${input.paymentMethod}`,
            },
          },
        },
      });

      const transaction = await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          paymentMethodId: input.cardPayment?.savedCardId || null,
          gatewayProvider: gateway.provider,
          idempotencyKey: `tx_${idempotencyKey}`,
          channel: input.paymentMethod,
          status: "PENDING",
          amountInCents: breakdown.totalInCents,
          installments: input.cardPayment?.installments ?? 1,
          cardLast4: input.cardPayment?.last4 ?? null,
        },
      });

      return { user, address, order, transaction, breakdown };
    });

    let chargeResult: GatewayChargeOutput;
    try {
      chargeResult = await gateway.createCharge({
        idempotencyKey,
        orderNumber: prepared.order.orderNumber,
        amountInCents: prepared.order.totalInCents,
        description: `Pedido Cultivida ${prepared.order.orderNumber} (${prepared.breakdown.lines.length} itens)`,
        channel: input.paymentMethod,
        payer: {
          email: prepared.user.email,
          fullName: prepared.user.fullName,
          documentType: prepared.user.documentType,
          documentNumber: prepared.user.documentNumber,
          gatewayCustomerId: prepared.user.gatewayCustomerId,
          address: {
            cep: prepared.address.cep,
            street: prepared.address.street,
            number: prepared.address.number,
            neighborhood: prepared.address.neighborhood,
            city: prepared.address.city,
            state: prepared.address.state,
          },
        },
        card:
          input.paymentMethod === "CREDIT_CARD" && input.cardPayment
            ? {
                token: input.cardPayment.token,
                paymentMethodCode: input.cardPayment.paymentMethodId,
                issuerId: input.cardPayment.issuerId,
                installments: input.cardPayment.installments,
                last4: input.cardPayment.last4,
              }
            : undefined,
      });
    } catch (gatewayErr) {
      await prisma.$transaction(async (tx) => {
        await releaseOrderStockIdempotent({
          tx,
          orderId: prepared.order.id,
          reason: "Estorno automático por falha imediata no gateway",
          requestId,
        });
        await tx.paymentTransaction.update({
          where: { id: prepared.transaction.id },
          data: {
            status: "REJECTED",
            gatewayStatusDetail:
              gatewayErr instanceof MercadoPagoApiError ? gatewayErr.message : "gateway_error",
          },
        });
        await tx.order.update({
          where: { id: prepared.order.id },
          data: { status: "CANCELLED", cancelledAt: new Date() },
        });
        await tx.idempotencyKey.deleteMany({
          where: {
            userId: claims.sub,
            endpoint: ENDPOINT_ID,
            key: idempotencyKey,
          },
        });
      });

      const msg =
        gatewayErr instanceof MercadoPagoApiError
          ? `Pagamento não autorizado pelo gateway: ${gatewayErr.message}`
          : "Falha ao processar cobrança junto ao gateway.";
      return secureJsonResponse({ error: msg }, { status: 402, requestId });
    }

    const nextOrderStatus = mapPaymentToOrderStatus(chargeResult.status);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.update({
        where: { id: prepared.transaction.id },
        data: {
          gatewayTransactionId: chargeResult.gatewayTransactionId,
          status: chargeResult.status,
          gatewayRawStatus: chargeResult.rawStatus,
          gatewayStatusDetail: chargeResult.statusDetail,
          cardBrand: chargeResult.cardBrand ?? null,
          cardLast4: chargeResult.cardLast4 ?? prepared.transaction.cardLast4,
          installments: chargeResult.installments,
          installmentAmountInCents: chargeResult.installmentAmountInCents ?? null,
          pixQrCode: chargeResult.pixQrCode ?? null,
          pixQrCodeBase64: chargeResult.pixQrCodeBase64 ?? null,
          pixTicketUrl: chargeResult.pixTicketUrl ?? null,
          pixExpiresAt: chargeResult.pixExpiresAt ?? null,
          boletoBarcode: chargeResult.boletoBarcode ?? null,
          boletoDigitableLine: chargeResult.boletoDigitableLine ?? null,
          boletoPdfUrl: chargeResult.boletoPdfUrl ?? null,
          boletoExpiresAt: chargeResult.boletoExpiresAt ?? null,
          approvedAt: chargeResult.status === "APPROVED" ? now : null,
        },
      });

      if (nextOrderStatus === "CANCELLED") {
        await releaseOrderStockIdempotent({
          tx,
          orderId: prepared.order.id,
          reason: "Pagamento recusado sincronamente",
          requestId,
        });
      }

      await tx.order.update({
        where: { id: prepared.order.id },
        data: {
          status: nextOrderStatus,
          paidAt: nextOrderStatus === "PAID" ? now : null,
          cancelledAt: nextOrderStatus === "CANCELLED" ? now : null,
        },
      });

      if (nextOrderStatus !== "PENDING_PAYMENT") {
        await tx.orderTimelineEvent.create({
          data: {
            orderId: prepared.order.id,
            fromStatus: "PENDING_PAYMENT",
            toStatus: nextOrderStatus,
            title:
              nextOrderStatus === "PAID"
                ? "Pagamento confirmado imediatamente"
                : "Pedido cancelado por recusa de pagamento",
          },
        });
      }
    });

    // Notificações In-App + Outbox E-mail/WhatsApp
    await emitPlatformNotification({
      userId: prepared.user.id,
      userEmail: prepared.user.email,
      userPhone: prepared.user.phone,
      orderId: prepared.order.id,
      type: "ORDER_CREATED",
      title: `Pedido #${prepared.order.orderNumber} recebido!`,
      body: `Reservamos seus cremes artesanais Cultivida. Total: R$ ${(
        prepared.order.totalInCents / 100
      ).toFixed(2)}.`,
      actionUrl: "/conta",
      idempotencyKey: `notif:order_created:${prepared.order.id}`,
    });

    if (nextOrderStatus === "PAID") {
      await emitPlatformNotification({
        userId: prepared.user.id,
        userEmail: prepared.user.email,
        userPhone: prepared.user.phone,
        orderId: prepared.order.id,
        type: "PAYMENT_CONFIRMED",
        title: `Pagamento aprovado — Pedido #${prepared.order.orderNumber}`,
        body: "Seu pedido já entrou na fila da nossa expedição em Garibaldi/RS!",
        actionUrl: "/conta",
        idempotencyKey: `notif:payment_confirmed:${prepared.order.id}`,
      });
    } else if (nextOrderStatus === "PENDING_PAYMENT") {
      await emitPlatformNotification({
        userId: prepared.user.id,
        userEmail: prepared.user.email,
        userPhone: prepared.user.phone,
        orderId: prepared.order.id,
        type: "PAYMENT_PENDING",
        title: `Aguardando pagamento (${input.paymentMethod}) — #${prepared.order.orderNumber}`,
        body:
          input.paymentMethod === "PIX"
            ? "Conclua o Pix para liberarmos o envio imediato."
            : "Boleto emitido! Assim que compensado seu pedido segue para expedição.",
        actionUrl: "/conta",
        idempotencyKey: `notif:payment_pending:${prepared.order.id}`,
      });
    }

    // Salva opcionalmente novo cartão na carteira PaymentMethod
    if (
      input.paymentMethod === "CREDIT_CARD" &&
      input.cardPayment?.saveCardToWallet &&
      !input.cardPayment.savedCardId &&
      input.cardPayment.last4 &&
      input.cardPayment.expMonth &&
      input.cardPayment.expYear &&
      input.cardPayment.cardholderName &&
      chargeResult.status !== "REJECTED"
    ) {
      try {
        const custId =
          prepared.user.gatewayCustomerId ??
          (await gateway.ensureCustomer({
            email: prepared.user.email,
            fullName: prepared.user.fullName,
            documentType: prepared.user.documentType,
            documentNumber: prepared.user.documentNumber,
            phoneDigits: prepared.user.phone,
          }));

        if (!prepared.user.gatewayCustomerId) {
          await prisma.user.update({
            where: { id: prepared.user.id },
            data: { gatewayCustomerId: custId },
          });
        }

        const vaulted = await gateway.vaultCard({
          gatewayCustomerId: custId,
          token: input.cardPayment.token,
          paymentMethodCode: input.cardPayment.paymentMethodId,
          issuerId: input.cardPayment.issuerId,
          holderName: input.cardPayment.cardholderName,
          last4: input.cardPayment.last4,
          expMonth: input.cardPayment.expMonth,
          expYear: input.cardPayment.expYear,
        });

        await prisma.paymentMethod.upsert({
          where: {
            userId_gatewayProvider_cardToken: {
              userId: prepared.user.id,
              gatewayProvider: vaulted.gatewayProvider,
              cardToken: vaulted.cardToken,
            },
          },
          update: { isActive: true },
          create: {
            userId: prepared.user.id,
            gatewayProvider: vaulted.gatewayProvider,
            gatewayCustomerId: custId,
            cardToken: vaulted.cardToken,
            paymentMethodCode: vaulted.paymentMethodCode,
            issuerId: vaulted.issuerId ?? null,
            brand: vaulted.brand,
            last4: vaulted.last4,
            expMonth: vaulted.expMonth,
            expYear: vaulted.expYear,
            holderName: vaulted.holderName,
            isDefault: false,
            isActive: true,
          },
        });
      } catch {
        // Não interrompe pedido já faturado
      }
    }

    const responsePayload = {
      message:
        input.paymentMethod === "PIX"
          ? "QR Code Pix gerado com 3% de desconto aplicado!"
          : input.paymentMethod === "BOLETO"
          ? "Boleto registrado gerado com sucesso!"
          : chargeResult.status === "APPROVED"
          ? "Pagamento aprovado! Seu pedido Cultivida já está confirmado."
          : "Pedido registrado. Acompanhe o status do pagamento.",
      order: {
        id: prepared.order.id,
        orderNumber: prepared.order.orderNumber,
        status: nextOrderStatus,
        subtotalInCents: prepared.order.subtotalInCents,
        couponDiscountInCents: prepared.order.couponDiscountInCents,
        pixDiscountInCents: prepared.order.pixDiscountInCents,
        discountInCents:
          prepared.order.couponDiscountInCents + prepared.order.pixDiscountInCents,
        shippingInCents: prepared.order.shippingInCents,
        totalInCents: prepared.order.totalInCents,
      },
      payment: {
        id: prepared.transaction.id,
        mpPaymentId: chargeResult.gatewayTransactionId,
        gatewayTransactionId: chargeResult.gatewayTransactionId,
        method: input.paymentMethod,
        status: chargeResult.status,
        statusDetail: chargeResult.statusDetail,
        installments: chargeResult.installments,
        pix:
          input.paymentMethod === "PIX"
            ? {
                qrCode: chargeResult.pixQrCode ?? null,
                qrCodeBase64: chargeResult.pixQrCodeBase64 ?? null,
                ticketUrl: chargeResult.pixTicketUrl ?? null,
                expiresAt: chargeResult.pixExpiresAt?.toISOString() ?? null,
              }
            : null,
        boleto:
          input.paymentMethod === "BOLETO"
            ? {
                barcode: chargeResult.boletoBarcode ?? null,
                digitableLine: chargeResult.boletoDigitableLine ?? null,
                pdfUrl: chargeResult.boletoPdfUrl ?? null,
                expiresAt: chargeResult.boletoExpiresAt?.toISOString() ?? null,
              }
            : null,
      },
    };

    await prisma.idempotencyKey.update({
      where: {
        userId_endpoint_key: {
          userId: claims.sub,
          endpoint: ENDPOINT_ID,
          key: idempotencyKey,
        },
      },
      data: {
        responseStatus: 201,
        responseBody: responsePayload as unknown as Prisma.InputJsonObject,
        completedAt: new Date(),
      },
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ORDER_CREATED",
      severity: "INFO",
      entityType: "Order",
      entityId: prepared.order.id,
      ipAddress: ip,
      userAgent,
      requestId,
      metadata: {
        orderNumber: prepared.order.orderNumber,
        totalInCents: prepared.order.totalInCents,
        channel: input.paymentMethod,
        gatewayTransactionId: chargeResult.gatewayTransactionId,
        paymentStatus: chargeResult.status,
      },
    });

    reqLog.info(
      {
        orderNumber: prepared.order.orderNumber,
        channel: input.paymentMethod,
        totalInCents: prepared.order.totalInCents,
      },
      "Pedido Cultivida criado com estoque atômico reservado"
    );

    return secureJsonResponse(responsePayload, { status: 201, requestId });
  } catch (error) {
    await prisma.idempotencyKey
      .deleteMany({
        where: {
          userId: claims.sub,
          endpoint: ENDPOINT_ID,
          key: idempotencyKey,
          completedAt: null,
        },
      })
      .catch(() => undefined);

    if (error instanceof CheckoutBusinessError) {
      return secureJsonResponse({ error: error.message, code: error.code }, { status: 400, requestId });
    }

    reqLog.error(
      { reason: error instanceof Error ? error.message : "unknown" },
      "Falha inesperada no checkout"
    );
    return secureJsonResponse(
      { error: "Erro interno ao processar pedido. Verifique a conexão com o PostgreSQL." },
      { status: 500, requestId }
    );
  } finally {
    await releaseIdempotencyLock(lockKey, lockToken);
  }
}
