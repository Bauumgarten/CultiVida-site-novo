import crypto from "node:crypto";
import { type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSetup,
  verifyTotpCode,
} from "@/lib/security/totp";

const confirmTotpSchema = z
  .object({
    code: z.string().trim().regex(/^\d{6}$/, "Informe os 6 dígitos do autenticador."),
  })
  .strict();

export async function GET(request: NextRequest) {
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, email: true, totpEnabled: true },
    });

    if (!user) {
      return secureJsonResponse({ error: "Usuário não encontrado." }, { status: 404 });
    }

    const setup = generateTotpSetup(user.email, "CultiVida");
    const encrypted = encryptTotpSecret(setup.secretBase32);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        totpSecretEncrypted: encrypted,
      },
    });

    return secureJsonResponse({
      totpEnabled: user.totpEnabled,
      secretBase32: setup.secretBase32,
      otpauthUrl: setup.otpauthUrl,
    });
  } catch {
    return secureJsonResponse({ error: "Erro ao preparar 2FA TOTP." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida." }, { status: 403 });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "Payload inválido." }, { status: 400 });
  }

  const parsed = confirmTotpSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse({ error: "Código 2FA inválido." }, { status: 422 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: { id: true, totpSecretEncrypted: true },
    });

    if (!user?.totpSecretEncrypted) {
      return secureJsonResponse(
        { error: "Inicie a configuração do 2FA antes de confirmar o código." },
        { status: 400 }
      );
    }

    const secret = decryptTotpSecret(user.totpSecretEncrypted);
    if (!verifyTotpCode(secret, parsed.data.code)) {
      return secureJsonResponse({ error: "Código TOTP incorreto ou expirado." }, { status: 400 });
    }

    const rawBackupCodes = Array.from({ length: 6 }, () =>
      crypto.randomBytes(4).toString("hex").toUpperCase()
    );
    const backupHashes = rawBackupCodes.map((c) => sha256Hex(c));

    await prisma.user.update({
      where: { id: user.id },
      data: {
        totpEnabled: true,
        totpVerifiedAt: new Date(),
        totpBackupCodeHashes: backupHashes,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: "TWO_FACTOR_ENABLED",
      severity: "INFO",
      entityType: "User",
      entityId: user.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
    });

    return secureJsonResponse({
      message: "Autenticação em duas etapas (2FA) ativada com sucesso!",
      backupCodes: rawBackupCodes,
    });
  } catch {
    return secureJsonResponse({ error: "Erro ao ativar 2FA." }, { status: 500 });
  }
}
