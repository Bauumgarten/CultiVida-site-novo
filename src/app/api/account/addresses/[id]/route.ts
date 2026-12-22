import { type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";

const setDefaultAddressSchema = z
  .object({
    isDefaultShipping: z.boolean().optional(),
    isDefaultBilling: z.boolean().optional(),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = setDefaultAddressSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Dados inválidos." }, { status: 422 });
  }

  try {
    // Escopo estrito por userId para prevenção contra IDOR
    const address = await prisma.address.findFirst({
      where: { id, userId: claims.sub },
    });

    if (!address) {
      return secureJsonResponse({ error: "Endereço não encontrado." }, { status: 404 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsed.data.isDefaultShipping) {
        await tx.address.updateMany({
          where: { userId: claims.sub },
          data: { isDefaultShipping: false },
        });
      }
      if (parsed.data.isDefaultBilling) {
        await tx.address.updateMany({
          where: { userId: claims.sub },
          data: { isDefaultBilling: false },
        });
      }

      return tx.address.update({
        where: { id: address.id },
        data: {
          ...(parsed.data.isDefaultShipping !== undefined
            ? { isDefaultShipping: parsed.data.isDefaultShipping }
            : {}),
          ...(parsed.data.isDefaultBilling !== undefined
            ? { isDefaultBilling: parsed.data.isDefaultBilling }
            : {}),
        },
      });
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ADDRESS_UPDATED",
      severity: "INFO",
      entityType: "Address",
      entityId: updated.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
    });

    return secureJsonResponse({ message: "Endereço atualizado.", address: updated });
  } catch {
    return secureJsonResponse({ error: "Erro ao atualizar endereço." }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  const { id } = await context.params;

  try {
    const address = await prisma.address.findFirst({
      where: { id, userId: claims.sub },
    });

    if (!address) {
      return secureJsonResponse({ error: "Endereço não encontrado." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      await tx.address.delete({ where: { id: address.id } });

      if (address.isDefaultShipping) {
        const nextAddr = await tx.address.findFirst({
          where: { userId: claims.sub },
          orderBy: { createdAt: "desc" },
        });
        if (nextAddr) {
          await tx.address.update({
            where: { id: nextAddr.id },
            data: { isDefaultShipping: true },
          });
        }
      }
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ADDRESS_DELETED",
      severity: "INFO",
      entityType: "Address",
      entityId: address.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
    });

    return secureJsonResponse({ message: "Endereço removido com sucesso." });
  } catch {
    return secureJsonResponse({ error: "Erro ao remover endereço." }, { status: 500 });
  }
}
