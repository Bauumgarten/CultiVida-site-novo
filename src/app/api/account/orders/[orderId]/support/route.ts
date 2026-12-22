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
import { supportTicketSchema } from "@/lib/validators/schemas";
import { emitPlatformNotification } from "@/server/services/notification-service";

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

  const parsed = supportTicketSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Preencha o assunto e a descrição da solicitação.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: claims.sub },
      include: { user: { select: { email: true, phone: true } } },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId });
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        orderId: order.id,
        userId: claims.sub,
        type: parsed.data.type,
        subject: parsed.data.subject,
        description: parsed.data.description,
      },
    });

    await emitPlatformNotification({
      userId: claims.sub,
      userEmail: order.user.email,
      userPhone: order.user.phone,
      orderId: order.id,
      type: "SUPPORT_TICKET_UPDATED",
      title: `Atendimento aberto — Pedido #${order.orderNumber}`,
      body: `Protocolo registrado (${parsed.data.subject}). Nossa equipe responderá em breve.`,
      actionUrl: "/conta",
      idempotencyKey: `notif:ticket:${ticket.id}`,
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "SUPPORT_TICKET_CREATED",
      severity: "INFO",
      entityType: "SupportTicket",
      entityId: ticket.id,
      ipAddress: extractClientIp(request.headers),
      requestId,
      metadata: { orderNumber: order.orderNumber, type: ticket.type },
    });

    return secureJsonResponse(
      { message: "Solicitação de suporte/troca aberta com sucesso!", ticket },
      { status: 201, requestId }
    );
  } catch {
    return secureJsonResponse({ error: "Erro ao registrar chamado." }, { status: 500, requestId });
  }
}
