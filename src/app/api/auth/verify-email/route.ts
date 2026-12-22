import { type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { secureJsonResponse } from "@/lib/security/session";

const verifyEmailSchema = z
  .object({
    token: z.string().trim().min(20).max(200),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({ key: `auth:verify-email:${ip}`, limit: 15, windowMs: 900_000 });
  if (!rl.allowed) {
    return secureJsonResponse({ error: "Muitas tentativas. Aguarde." }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "Payload inválido." }, { status: 400 });
  }

  const parsed = verifyEmailSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Token de verificação inválido." }, { status: 400 });
  }

  const tokenHash = sha256Hex(parsed.data.token);

  try {
    const tokenRecord = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !tokenRecord ||
      tokenRecord.consumedAt ||
      tokenRecord.expiresAt.getTime() <= Date.now()
    ) {
      return secureJsonResponse(
        { error: "Link de verificação inválido, já utilizado ou expirado." },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.emailVerificationToken.update({
        where: { id: tokenRecord.id },
        data: { consumedAt: now },
      }),
      prisma.user.update({
        where: { id: tokenRecord.userId },
        data: {
          emailVerifiedAt: now,
          status: tokenRecord.user.status === "PENDING_VERIFICATION" ? "ACTIVE" : tokenRecord.user.status,
        },
      }),
    ]);

    await recordAuditLog({
      userId: tokenRecord.userId,
      action: "EMAIL_VERIFIED",
      severity: "INFO",
      entityType: "User",
      entityId: tokenRecord.userId,
      ipAddress: ip,
      userAgent: request.headers.get("user-agent"),
    });

    return secureJsonResponse({ message: "E-mail verificado com sucesso! Sua conta está ativa." });
  } catch {
    return secureJsonResponse({ error: "Erro ao verificar e-mail." }, { status: 500 });
  }
}
