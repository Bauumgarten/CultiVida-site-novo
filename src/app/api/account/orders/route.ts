import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  try {
    const orders = await prisma.order.findMany({
      where: { userId: claims.sub },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        items: true,
        timelineEvents: {
          orderBy: { createdAt: "asc" },
        },
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
        paymentProofs: {
          orderBy: { createdAt: "desc" },
          take: 3,
          select: {
            id: true,
            storedObjectId: true,
            status: true,
            notes: true,
            rejectionReason: true,
            createdAt: true,
          },
        },
        addressChangeRequests: {
          orderBy: { createdAt: "desc" },
          take: 2,
        },
        supportTickets: {
          orderBy: { createdAt: "desc" },
          take: 3,
        },
      },
    });

    return secureJsonResponse({ orders }, { requestId });
  } catch {
    return secureJsonResponse(
      { error: "Erro ao consultar histórico de pedidos." },
      { status: 500, requestId }
    );
  }
}
