import { type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { verifySameOriginRequest } from "@/lib/security/headers";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";

const markReadSchema = z
  .object({
    notificationId: z.string().trim().max(80).optional(),
    markAll: z.boolean().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ notifications: [], unreadCount: 0 }, { status: 401, requestId });
  }

  try {
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: claims.sub },
        orderBy: { createdAt: "desc" },
        take: 35,
      }),
      prisma.notification.count({
        where: { userId: claims.sub, isRead: false },
      }),
    ]);

    return secureJsonResponse({ notifications, unreadCount }, { requestId });
  } catch {
    return secureJsonResponse({ notifications: [], unreadCount: 0 }, { requestId });
  }
}

export async function PATCH(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Parâmetros inválidos." }, { status: 422, requestId });
  }

  const now = new Date();
  try {
    if (parsed.data.markAll) {
      await prisma.notification.updateMany({
        where: { userId: claims.sub, isRead: false },
        data: { isRead: true, readAt: now },
      });
    } else if (parsed.data.notificationId) {
      await prisma.notification.updateMany({
        where: { id: parsed.data.notificationId, userId: claims.sub },
        data: { isRead: true, readAt: now },
      });
    }

    return secureJsonResponse({ message: "Notificações atualizadas." }, { requestId });
  } catch {
    return secureJsonResponse({ error: "Erro ao atualizar notificações." }, { status: 500, requestId });
  }
}
