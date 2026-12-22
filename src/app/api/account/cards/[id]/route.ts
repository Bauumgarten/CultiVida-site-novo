import { type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { getPaymentGateway } from "@/server/gateways/payment-gateway";

const patchCardSchema = z
  .object({
    isDefault: z.literal(true),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = patchCardSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Operação inválida." }, { status: 422, requestId });
  }

  try {
    const method = await prisma.paymentMethod.findFirst({
      where: { id, userId: claims.sub, isActive: true },
    });

    if (!method) {
      return secureJsonResponse({ error: "Cartão não encontrado." }, { status: 404, requestId });
    }

    await prisma.$transaction([
      prisma.paymentMethod.updateMany({
        where: { userId: claims.sub, isActive: true },
        data: { isDefault: false },
      }),
      prisma.paymentMethod.update({
        where: { id: method.id },
        data: { isDefault: true },
      }),
    ]);

    await recordAuditLog({
      userId: claims.sub,
      action: "PAYMENT_METHOD_SET_DEFAULT",
      severity: "INFO",
      entityType: "PaymentMethod",
      entityId: method.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      requestId,
      metadata: { brand: method.brand, last4: method.last4 },
    });

    return secureJsonResponse({ message: "Cartão definido como padrão." }, { requestId });
  } catch {
    return secureJsonResponse({ error: "Erro ao atualizar cartão padrão." }, { status: 500, requestId });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const { id } = await context.params;

  try {
    const method = await prisma.paymentMethod.findFirst({
      where: { id, userId: claims.sub, isActive: true },
    });

    if (!method) {
      return secureJsonResponse({ error: "Cartão não encontrado." }, { status: 404, requestId });
    }

    try {
      await getPaymentGateway().removeVaultedCard({
        gatewayCustomerId: method.gatewayCustomerId,
        cardToken: method.cardToken,
      });
    } catch {
      // Prossegue com revogação local mesmo se já removido no cofre externo
    }

    await prisma.$transaction(async (tx) => {
      await tx.paymentMethod.update({
        where: { id: method.id },
        data: { isActive: false, isDefault: false },
      });

      if (method.isDefault) {
        const nextMethod = await tx.paymentMethod.findFirst({
          where: { userId: claims.sub, isActive: true },
          orderBy: { createdAt: "desc" },
        });
        if (nextMethod) {
          await tx.paymentMethod.update({
            where: { id: nextMethod.id },
            data: { isDefault: true },
          });
        }
      }
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "PAYMENT_METHOD_REMOVED",
      severity: "WARNING",
      entityType: "PaymentMethod",
      entityId: method.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      requestId,
      metadata: { brand: method.brand, last4: method.last4 },
    });

    return secureJsonResponse(
      { message: "Cartão removido da carteira com segurança." },
      { requestId }
    );
  } catch {
    return secureJsonResponse({ error: "Erro ao remover cartão." }, { status: 500, requestId });
  }
}
