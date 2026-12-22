import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";
import {
  consumeDummyPasswordVerify,
  sha256Hex,
  verifyPasswordArgon2id,
} from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  issueSessionForUser,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { decryptTotpSecret, verifyTotpCode } from "@/lib/security/totp";
import { maskDocumentForDisplay } from "@/lib/validators/cpf-cnpj";
import { loginSchema } from "@/lib/validators/schemas";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem da requisição inválida (CSRF)." }, { status: 403, requestId });
  }

  const env = getServerEnv();
  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "unknown";

  const ipLimit = checkRateLimit({
    key: `auth:login:ip:${ip}`,
    limit: env.RATE_LIMIT_AUTH_MAX,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });

  if (!ipLimit.allowed) {
    return secureJsonResponse(
      { error: "Muitas tentativas de login. Aguarde antes de tentar novamente." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSeconds) }, requestId }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return secureJsonResponse({ error: "Corpo JSON inválido." }, { status: 400, requestId });
  }

  const parsed = loginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return secureJsonResponse({ error: "E-mail ou senha inválidos." }, { status: 400, requestId });
  }

  const { email, password, totpCode } = parsed.data;
  const accountKey = `auth:login:acct:${sha256Hex(email).slice(0, 24)}`;
  const acctLimit = checkRateLimit({
    key: accountKey,
    limit: env.RATE_LIMIT_AUTH_MAX,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });

  if (!acctLimit.allowed) {
    return secureJsonResponse(
      { error: "Muitas tentativas para esta conta. Aguarde alguns minutos." },
      { status: 429, headers: { "Retry-After": String(acctLimit.retryAfterSeconds) }, requestId }
    );
  }

  try {
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user || user.status === "SUSPENDED") {
      await consumeDummyPasswordVerify(password);
      return secureJsonResponse({ error: "E-mail ou senha incorretos." }, { status: 401, requestId });
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      await consumeDummyPasswordVerify(password);
      return secureJsonResponse(
        { error: "Conta temporariamente protegida após tentativas falhas. Tente novamente em instantes." },
        { status: 423, requestId }
      );
    }

    const passwordValid = await verifyPasswordArgon2id(user.passwordHash, password);
    if (!passwordValid) {
      const nextFailures = user.failedLoginAttempts + 1;
      const shouldLock = nextFailures >= MAX_FAILED_ATTEMPTS;

      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextFailures,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
        },
      });

      await recordAuditLog({
        userId: user.id,
        action: "AUTH_LOGIN_FAILED",
        severity: shouldLock ? "CRITICAL" : "WARNING",
        entityType: "User",
        entityId: user.id,
        ipAddress: ip,
        userAgent,
        requestId,
        metadata: { failedAttempts: nextFailures, locked: shouldLock },
      });

      return secureJsonResponse({ error: "E-mail ou senha incorretos." }, { status: 401, requestId });
    }

    if (user.totpEnabled && user.totpSecretEncrypted) {
      if (!totpCode) {
        return secureJsonResponse(
          { requiresTwoFactor: true, message: "Informe o código de 6 dígitos do seu autenticador 2FA." },
          { status: 202, requestId }
        );
      }

      const totpSecret = decryptTotpSecret(user.totpSecretEncrypted);
      if (!verifyTotpCode(totpSecret, totpCode)) {
        await recordAuditLog({
          userId: user.id,
          action: "AUTH_LOGIN_FAILED",
          severity: "WARNING",
          entityType: "User",
          entityId: user.id,
          ipAddress: ip,
          userAgent,
          requestId,
          metadata: { reason: "INVALID_TOTP_CODE" },
        });
        return secureJsonResponse({ error: "Código 2FA inválido ou expirado." }, { status: 401, requestId });
      }
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: ip,
      },
    });

    await recordAuditLog({
      userId: user.id,
      action: "AUTH_LOGIN_SUCCESS",
      severity: "INFO",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
      userAgent,
      requestId,
      metadata: { role: user.role },
    });

    const response = secureJsonResponse(
      {
        message: "Autenticação realizada com sucesso.",
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          role: user.role,
          documentType: user.documentType,
          maskedDocument: maskDocumentForDisplay(user.documentNumber),
          status: user.status,
          totpEnabled: user.totpEnabled,
        },
      },
      { requestId }
    );

    await issueSessionForUser({
      response,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        totpEnabled: user.totpEnabled,
      },
      ipAddress: ip,
      userAgent,
    });

    return response;
  } catch {
    return secureJsonResponse(
      { error: "Erro interno ao autenticar. Verifique a conexão com o PostgreSQL." },
      { status: 500, requestId }
    );
  }
}
