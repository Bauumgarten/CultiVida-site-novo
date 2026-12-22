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
import {
  assertOrderStateTransition,
  OrderStateViolationError,
} from "@/server/services/order-state-machine";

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

    assertOrderStateTransition({
      actor: claims.role,
      fromStatus: order.status,
      toStatus: "DELIVERED",
      isOrderOwner: true,
    });

    const now = new Date();
    await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id },
        data: {
          status: "DELIVERED",
          deliveredAt: now,
          deliveryConfirmedByCustomerAt: now,
        },
      }),
      prisma.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          actorId: claims.sub,
          fromStatus: order.status,
          toStatus: "DELIVERED",
          title: "Recebimento confirmado pelo cliente",
        },
      }),
    ]);

    await emitPlatformNotification({
      userId: claims.sub,
      userEmail: order.user.email,
      userPhone: order.user.phone,
      orderId: order.id,
      type: "DELIVERED",
      title: `Pedido #${order.orderNumber} entregue!`,
      body: "Que alegria! Aproveite seus cremes artesanais Cultivida.",
      actionUrl: "/conta",
      idempotencyKey: `notif:delivered:${order.id}`,
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ORDER_DELIVERY_CONFIRMED",
      severity: "INFO",
      entityType: "Order",
      entityId: order.id,
      ipAddress: extractClientIp(request.headers),
      requestId,
      metadata: { orderNumber: order.orderNumber },
    });

    return secureJsonResponse(
      { message: "Entrega confirmada! Obrigado por cultivar o natural conosco." },
      { requestId }
    );
  } catch (err) {
    if (err instanceof OrderStateViolationError) {
      return secureJsonResponse({ error: err.message }, { status: err.statusCode, requestId });
    }
    return secureJsonResponse({ error: "Erro ao confirmar entrega." }, { status: 500, requestId });
  }
}
