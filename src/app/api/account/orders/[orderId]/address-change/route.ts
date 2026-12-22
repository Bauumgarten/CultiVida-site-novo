import { type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { calculateShippingByCep } from "@/lib/checkout/pricing";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { orderAddressChangeSchema } from "@/lib/validators/schemas";
import { canModifyAddressBeforeShipment } from "@/server/services/order-state-machine";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const { orderId } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = orderAddressChangeSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Revise os dados do endereço solicitado.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: claims.sub },
      include: {
        items: {
          include: { variant: { select: { weightGrams: true } } },
        },
      },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId });
    }

    if (!canModifyAddressBeforeShipment(order.status)) {
      return secureJsonResponse(
        { error: "O pedido já foi despachado e não aceita alteração de endereço." },
        { status: 400, requestId }
      );
    }

    const currentSnapshot = order.shippingAddressSnapshot as Record<string, unknown>;
    const currentCep = String(currentSnapshot?.cep ?? "");
    const netSubtotal = Math.max(100, order.subtotalInCents - order.couponDiscountInCents);
    const totalWeightGrams = order.items.reduce(
      (sum, item) => sum + (item.variant.weightGrams ?? 340) * item.quantity,
      0
    );

    const oldCalc = calculateShippingByCep({
      cep: currentCep,
      netSubtotalInCents: netSubtotal,
      totalWeightGrams,
    });

    const newCalc = calculateShippingByCep({
      cep: parsed.data.cep,
      netSubtotalInCents: netSubtotal,
      totalWeightGrams,
    });

    const shippingDelta = newCalc.shippingInCents - order.shippingInCents;
    const regionChanged = oldCalc.regionTier !== newCalc.regionTier;
    const requiresOperatorApproval = regionChanged || shippingDelta !== 0;

    const requestedSnapshot: Prisma.InputJsonObject = {
      label: "Ajustado",
      recipientName: parsed.data.recipientName,
      cep: parsed.data.cep,
      street: parsed.data.street,
      number: parsed.data.number,
      complement: parsed.data.complement || null,
      neighborhood: parsed.data.neighborhood,
      city: parsed.data.city,
      state: parsed.data.state,
    };

    if (requiresOperatorApproval) {
      const changeReq = await prisma.orderAddressChangeRequest.create({
        data: {
          orderId: order.id,
          requestedById: claims.sub,
          previousAddressSnapshot: order.shippingAddressSnapshot as Prisma.InputJsonValue,
          requestedAddressSnapshot: requestedSnapshot,
          requestedDeliveryNotes: parsed.data.deliveryNotes || null,
          previousShippingInCents: order.shippingInCents,
          recalculatedShippingInCents: newCalc.shippingInCents,
          shippingDeltaInCents: shippingDelta,
          requiresOperatorApproval: true,
          status: "PENDING_REVIEW",
        },
      });

      await recordAuditLog({
        userId: claims.sub,
        action: "ORDER_ADDRESS_CHANGE_REQUESTED",
        severity: "WARNING",
        entityType: "OrderAddressChangeRequest",
        entityId: changeReq.id,
        ipAddress: extractClientIp(request.headers),
        requestId,
        metadata: {
          orderNumber: order.orderNumber,
          oldCep: currentCep,
          newCep: parsed.data.cep,
          shippingDeltaInCents: shippingDelta,
        },
      });

      return secureJsonResponse(
        {
          requiresApproval: true,
          shippingDeltaInCents: shippingDelta,
          message:
            "O novo CEP altera a faixa logística. Sua solicitação foi enviada para aprovação da equipe operacional em Garibaldi/RS.",
        },
        { status: 202, requestId }
      );
    }

    // Ajuste dentro da mesma faixa e mesmo custo de frete (ex: complemento/observação)
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: {
          shippingAddressSnapshot: requestedSnapshot,
          deliveryNotes: parsed.data.deliveryNotes || order.deliveryNotes,
          addressConfirmedAt: new Date(),
        },
      }),
      prisma.orderAddressChangeRequest.create({
        data: {
          orderId: order.id,
          requestedById: claims.sub,
          previousAddressSnapshot: order.shippingAddressSnapshot as Prisma.InputJsonValue,
          requestedAddressSnapshot: requestedSnapshot,
          requestedDeliveryNotes: parsed.data.deliveryNotes || null,
          previousShippingInCents: order.shippingInCents,
          recalculatedShippingInCents: newCalc.shippingInCents,
          shippingDeltaInCents: 0,
          requiresOperatorApproval: false,
          status: "APPROVED",
          reviewedAt: new Date(),
        },
      }),
      prisma.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          actorId: claims.sub,
          fromStatus: order.status,
          toStatus: order.status,
          title: "Complemento/endereço atualizado sem mudança de faixa de frete",
        },
      }),
    ]);

    await recordAuditLog({
      userId: claims.sub,
      action: "ORDER_ADDRESS_CHANGE_REQUESTED",
      severity: "INFO",
      entityType: "Order",
      entityId: order.id,
      ipAddress: extractClientIp(request.headers),
      requestId,
      metadata: { orderNumber: order.orderNumber, autoAppliedSameTier: true },
    });

    return secureJsonResponse(
      {
        requiresApproval: false,
        message: "Endereço e observações de entrega atualizados com sucesso!",
      },
      { requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao processar solicitação de ajuste de endereço." },
      { status: 500, requestId }
    );
  }
}
