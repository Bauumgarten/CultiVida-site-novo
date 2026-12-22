import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import {
  hashPasswordArgon2id,
  verifyPasswordArgon2id,
} from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";
import { changePasswordSchema } from "@/lib/validators/schemas";

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403 });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({
    key: `acct:pwd:${claims.sub}`,
    limit: 5,
    windowMs: 900_000,
  });

  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitas tentativas de alteração de senha. Aguarde 15 minutos." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Verifique os requisitos da nova senha.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, passwordHash: true },
    });

    if (!user) {
      return secureJsonResponse({ error: "Usuário não encontrado." }, { status: 404 });
    }

    const validCurrent = await verifyPasswordArgon2id(
      user.passwordHash,
      parsed.data.currentPassword
    );
    if (!validCurrent) {
      return secureJsonResponse({ error: "A senha atual está incorreta." }, { status: 401 });
    }

    const newHash = await hashPasswordArgon2id(parsed.data.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash },
      }),
      prisma.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date(), revokeReason: "PASSWORD_CHANGED" },
      }),
    ]);

    await recordAuditLog({
      userId: user.id,
      action: "PASSWORD_CHANGED",
      severity: "WARNING",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
      userAgent: request.headers.get("user-agent"),
    });

    return secureJsonResponse({
      message: "Senha atualizada com sucesso e sessões antigas revogadas.",
    });
  } catch {
    return secureJsonResponse({ error: "Erro ao atualizar senha." }, { status: 500 });
  }
}
