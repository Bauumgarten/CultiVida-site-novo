import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { recordAuditLog } from "@/lib/security/audit";
import { generateOpaqueToken, hashPasswordArgon2id } from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  issueSessionForUser,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { maskDocumentForDisplay, parseAndValidateDocument } from "@/lib/validators/cpf-cnpj";
import { registerAccountSchema } from "@/lib/validators/schemas";

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse(
      { error: "Origem da requisição inválida (CSRF)." },
      { status: 403, requestId }
    );
  }

  const env = getServerEnv();
  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "unknown";

  const rl = checkRateLimit({
    key: `auth:register:${ip}`,
    limit: Math.max(5, Math.floor(env.RATE_LIMIT_AUTH_MAX / 2)),
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });

  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Limite de tentativas excedido. Tente novamente mais tarde." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) }, requestId }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return secureJsonResponse({ error: "Corpo JSON inválido." }, { status: 400, requestId });
  }

  const parsed = registerAccountSchema.safeParse(rawBody);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Verifique os dados informados no cadastro.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  const input = parsed.data;
  const docInfo = parseAndValidateDocument(input.documentNumber);
  if (!docInfo.valid || !docInfo.type) {
    return secureJsonResponse({ error: "CPF ou CNPJ inválido." }, { status: 422, requestId });
  }

  try {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { documentNumber: docInfo.digits }],
      },
      select: { id: true },
    });

    if (existing) {
      return secureJsonResponse(
        {
          error:
            "Não foi possível concluir o cadastro com os dados informados. Caso já possua conta, acesse o login.",
        },
        { status: 409, requestId }
      );
    }

    const passwordHash = await hashPasswordArgon2id(input.password);
    const { rawToken: rawVerifyToken, tokenHash: verifyTokenHash } = generateOpaqueToken(32);
    const now = new Date();
    const verifyExpires = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    // Se cadastro com CNPJ e flag B2B marcada, atribui perfil B2B_RESELLER (nunca OPERATOR/ADMIN!)
    const assignedRole =
      docInfo.type === "CNPJ" && input.isB2BResellerRequest ? "B2B_RESELLER" : "CUSTOMER";

    const createdUser = await prisma.$transaction(async (tx) => {
      return tx.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          documentType: docInfo.type!,
          documentNumber: docInfo.digits,
          phone: input.phone,
          birthDate: new Date(`${input.birthDate}T00:00:00.000Z`),
          passwordHash,
          role: assignedRole,
          status: "PENDING_VERIFICATION",
          termsAcceptedAt: now,
          privacyAcceptedAt: now,
          marketingOptIn: input.marketingOptIn,
          lastLoginAt: now,
          lastLoginIp: ip,
          addresses: {
            create: {
              label: input.address.label,
              recipientName: input.address.recipientName,
              cep: input.address.cep,
              street: input.address.street,
              number: input.address.number,
              complement: input.address.complement || null,
              neighborhood: input.address.neighborhood,
              city: input.address.city,
              state: input.address.state,
              ibgeCode: input.address.ibgeCode || null,
              reference: input.address.reference || null,
              isDefaultShipping: true,
              isDefaultBilling: true,
            },
          },
          emailVerificationTokens: {
            create: {
              tokenHash: verifyTokenHash,
              expiresAt: verifyExpires,
            },
          },
        },
      });
    });

    await recordAuditLog({
      userId: createdUser.id,
      action: "ACCOUNT_REGISTERED",
      severity: "INFO",
      entityType: "User",
      entityId: createdUser.id,
      ipAddress: ip,
      userAgent,
      requestId,
      metadata: {
        role: createdUser.role,
        documentType: createdUser.documentType,
        maskedDocument: maskDocumentForDisplay(createdUser.documentNumber),
        city: input.address.city,
        state: input.address.state,
      },
    });

    const response = secureJsonResponse(
      {
        message: "Conta Cultivida criada com sucesso!",
        user: {
          id: createdUser.id,
          fullName: createdUser.fullName,
          email: createdUser.email,
          role: createdUser.role,
          documentType: createdUser.documentType,
          maskedDocument: maskDocumentForDisplay(createdUser.documentNumber),
          status: createdUser.status,
          totpEnabled: createdUser.totpEnabled,
        },
        ...(env.NODE_ENV !== "production"
          ? { devEmailVerificationUrl: `/verificar-email?token=${rawVerifyToken}` }
          : {}),
      },
      { status: 201, requestId }
    );

    await issueSessionForUser({
      response,
      user: {
        id: createdUser.id,
        email: createdUser.email,
        fullName: createdUser.fullName,
        role: createdUser.role,
        totpEnabled: createdUser.totpEnabled,
      },
      ipAddress: ip,
      userAgent,
    });

    return response;
  } catch (error) {
    return secureJsonResponse(
      {
        error:
          error instanceof Error && error.message.includes("Can't reach database")
            ? "Banco PostgreSQL indisponível. Verifique o DATABASE_URL."
            : "Erro interno ao processar abertura de conta.",
      },
      { status: 500, requestId }
    );
  }
}
