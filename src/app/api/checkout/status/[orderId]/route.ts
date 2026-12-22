import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const { orderId } = await context.params;

  try {
    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: claims.sub,
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        totalInCents: true,
        paidAt: true,
        createdAt: true,
        transactions: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            channel: true,
            status: true,
            gatewayStatusDetail: true,
            pixQrCode: true,
            pixQrCodeBase64: true,
            pixExpiresAt: true,
            boletoDigitableLine: true,
            boletoPdfUrl: true,
            approvedAt: true,
          },
        },
      },
    });

    if (!order) {
      return secureJsonResponse({ error: "Pedido não encontrado." }, { status: 404, requestId });
    }

    return secureJsonResponse({ order }, { requestId });
  } catch {
    return secureJsonResponse(
      { error: "Erro ao consultar status do pedido." },
      { status: 500, requestId }
    );
  }
}
