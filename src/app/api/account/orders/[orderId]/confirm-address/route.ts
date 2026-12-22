import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { emitPlatformNotification } from "@/server/services/notification-service";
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

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: claims.sub },
      include: { user: { select: { email: true, phone: true } } },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId });
    }

    if (!canModifyAddressBeforeShipment(order.status)) {
      return secureJsonResponse(
        { error: "O endereço não pode mais ser modificado após o despacho do pedido." },
        { status: 400, requestId }
      );
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: { addressConfirmedAt: now },
      }),
      prisma.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          actorId: claims.sub,
          fromStatus: order.status,
          toStatus: order.status,
          title: "Endereço de entrega confirmado pelo cliente",
        },
      }),
    ]);

    await emitPlatformNotification({
      userId: claims.sub,
      userEmail: order.user.email,
      userPhone: order.user.phone,
      orderId: order.id,
      type: "ADDRESS_CONFIRMED",
      title: `Endereço confirmado — Pedido #${order.orderNumber}`,
      body: "Registramos a confirmação do seu endereço para expedição segura.",
      actionUrl: "/conta",
      idempotencyKey: `notif:addr_confirmed:${order.id}`,
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ORDER_ADDRESS_CONFIRMED",
      severity: "INFO",
      entityType: "Order",
      entityId: order.id,
      ipAddress: extractClientIp(request.headers),
      requestId,
      metadata: { orderNumber: order.orderNumber },
    });

    return secureJsonResponse(
      { message: "Endereço de entrega confirmado com sucesso!" },
      { requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao confirmar endereço do pedido." },
      { status: 500, requestId }
    );
  }
}
