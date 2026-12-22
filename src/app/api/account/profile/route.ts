import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";
import { formatPhoneBR, maskDocumentForDisplay } from "@/lib/validators/cpf-cnpj";
import { updateProfileSchema } from "@/lib/validators/schemas";

export async function GET(request: NextRequest) {
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        fullName: true,
        email: true,
        documentType: true,
        documentNumber: true,
        phone: true,
        birthDate: true,
        status: true,
        emailVerifiedAt: true,
        totpEnabled: true,
        marketingOptIn: true,
        createdAt: true,
      },
    });

    if (!user) {
      return secureJsonResponse({ error: "Conta não encontrada." }, { status: 404 });
    }

    return secureJsonResponse({
      profile: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        documentType: user.documentType,
        maskedDocument: maskDocumentForDisplay(user.documentNumber),
        phone: formatPhoneBR(user.phone),
        birthDate: user.birthDate.toISOString().slice(0, 10),
        status: user.status,
        emailVerified: Boolean(user.emailVerifiedAt),
        totpEnabled: user.totpEnabled,
        marketingOptIn: user.marketingOptIn,
        createdAt: user.createdAt.toISOString(),
      },
    });
  } catch {
    return secureJsonResponse({ error: "Erro ao carregar perfil." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Dados cadastrais inválidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  try {
    const updated = await prisma.user.update({
      where: { id: claims.sub },
      data: {
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        marketingOptIn: parsed.data.marketingOptIn,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        marketingOptIn: true,
      },
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "PROFILE_UPDATED",
      severity: "INFO",
      entityType: "User",
      entityId: claims.sub,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      metadata: { marketingOptIn: updated.marketingOptIn },
    });

    return secureJsonResponse({
      message: "Dados cadastrais atualizados com sucesso.",
      profile: {
        ...updated,
        phone: formatPhoneBR(updated.phone),
      },
    });
  } catch {
    return secureJsonResponse({ error: "Erro ao atualizar perfil." }, { status: 500 });
  }
}
