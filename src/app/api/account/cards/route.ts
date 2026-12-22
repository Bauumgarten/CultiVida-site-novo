import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { MercadoPagoApiError } from "@/lib/mercadopago/client";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import {
  assertNoRawCardData,
  PciSecurityViolationError,
} from "@/lib/security/pci-guard";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { isValidCardExpiry } from "@/lib/validators/luhn";
import { saveTokenizedCardSchema } from "@/lib/validators/schemas";
import { getPaymentGateway } from "@/server/gateways/payment-gateway";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  try {
    const methods = await prisma.paymentMethod.findMany({
      where: { userId: claims.sub, isActive: true },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    });

    return secureJsonResponse(
      {
        cards: methods.map((m) => ({
          id: m.id,
          mpCardId: m.cardToken,
          cardToken: m.cardToken,
          gatewayProvider: m.gatewayProvider,
          paymentMethodId: m.paymentMethodCode,
          issuerId: m.issuerId,
          brand: m.brand,
          last4: m.last4,
          firstSix: m.firstSix,
          expMonth: m.expMonth,
          expYear: m.expYear,
          cardholderName: m.holderName,
          isDefault: m.isDefault,
          createdAt: m.createdAt,
        })),
      },
      { requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao consultar carteira de cartões." },
      { status: 500, requestId }
    );
  }
}

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent");

  const rl = checkRateLimit({
    key: `acct:cards:${claims.sub}`,
    limit: 8,
    windowMs: 900_000,
  });

  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Limite de cadastro de cartões atingido. Aguarde alguns minutos." },
      { status: 429, requestId }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  try {
    assertNoRawCardData(rawBody);
  } catch (err) {
    if (err instanceof PciSecurityViolationError) {
      await recordAuditLog({
        userId: claims.sub,
        action: "SECURITY_VIOLATION_BLOCKED",
        severity: "CRITICAL",
        entityType: "PaymentMethod",
        ipAddress: ip,
        userAgent,
        requestId,
        metadata: { field: err.violationField, reason: "RAW_CARD_DATA_REJECTED" },
      });
      return secureJsonResponse(
        {
          error:
            "Operação bloqueada por política PCI-DSS: PAN completo e CVV jamais devem ser enviados ao servidor.",
        },
        { status: 400, requestId }
      );
    }
    throw err;
  }

  const parsed = saveTokenizedCardSchema.safeParse(rawBody);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Dados tokenizados do cartão inválidos.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  const input = parsed.data;
  if (!isValidCardExpiry(input.expMonth, input.expYear)) {
    return secureJsonResponse(
      { error: "A validade do cartão está expirada." },
      { status: 422, requestId }
    );
  }

  try {
    const gateway = getPaymentGateway();
    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      select: {
        id: true,
        email: true,
        fullName: true,
        documentType: true,
        documentNumber: true,
        phone: true,
        gatewayCustomerId: true,
      },
    });

    if (!user) {
      return secureJsonResponse({ error: "Usuário não encontrado." }, { status: 404, requestId });
    }

    const activeCount = await prisma.paymentMethod.count({
      where: { userId: user.id, isActive: true },
    });
    if (activeCount >= 8) {
      return secureJsonResponse(
        { error: "Sua carteira já atingiu o limite máximo de 8 cartões salvos." },
        { status: 400, requestId }
      );
    }

    let gatewayCustomerId = user.gatewayCustomerId;
    if (!gatewayCustomerId) {
      gatewayCustomerId = await gateway.ensureCustomer({
        email: user.email,
        fullName: user.fullName,
        documentType: user.documentType,
        documentNumber: user.documentNumber,
        phoneDigits: user.phone,
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { gatewayCustomerId },
      });
    }

    const vaulted = await gateway.vaultCard({
      gatewayCustomerId,
      token: input.token,
      paymentMethodCode: input.paymentMethodId,
      issuerId: input.issuerId,
      holderName: input.cardholderName,
      last4: input.last4,
      firstSix: input.firstSix,
      expMonth: input.expMonth,
      expYear: input.expYear,
    });

    const shouldBeDefault = activeCount === 0 || input.isDefault;

    const saved = await prisma.$transaction(async (tx) => {
      if (shouldBeDefault) {
        await tx.paymentMethod.updateMany({
          where: { userId: user.id, isActive: true },
          data: { isDefault: false },
        });
      }

      return tx.paymentMethod.upsert({
        where: {
          userId_gatewayProvider_cardToken: {
            userId: user.id,
            gatewayProvider: vaulted.gatewayProvider,
            cardToken: vaulted.cardToken,
          },
        },
        update: {
          isActive: true,
          isDefault: shouldBeDefault,
          expMonth: vaulted.expMonth,
          expYear: vaulted.expYear,
        },
        create: {
          userId: user.id,
          gatewayProvider: vaulted.gatewayProvider,
          gatewayCustomerId,
          cardToken: vaulted.cardToken,
          paymentMethodCode: vaulted.paymentMethodCode,
          issuerId: vaulted.issuerId ?? null,
          brand: vaulted.brand,
          last4: vaulted.last4,
          firstSix: vaulted.firstSix ?? null,
          expMonth: vaulted.expMonth,
          expYear: vaulted.expYear,
          holderName: vaulted.holderName,
          isDefault: shouldBeDefault,
          isActive: true,
        },
      });
    });

    await recordAuditLog({
      userId: user.id,
      action: "PAYMENT_METHOD_ADDED",
      severity: "INFO",
      entityType: "PaymentMethod",
      entityId: saved.id,
      ipAddress: ip,
      userAgent,
      requestId,
      metadata: {
        gatewayProvider: saved.gatewayProvider,
        brand: saved.brand,
        last4: saved.last4,
        expMonth: saved.expMonth,
        expYear: saved.expYear,
        isDefault: saved.isDefault,
      },
    });

    return secureJsonResponse(
      {
        message: "Cartão tokenizado com segurança e salvo na sua carteira.",
        card: {
          id: saved.id,
          mpCardId: saved.cardToken,
          paymentMethodId: saved.paymentMethodCode,
          issuerId: saved.issuerId,
          brand: saved.brand,
          last4: saved.last4,
          firstSix: saved.firstSix,
          expMonth: saved.expMonth,
          expYear: saved.expYear,
          cardholderName: saved.holderName,
          isDefault: saved.isDefault,
          createdAt: saved.createdAt,
        },
      },
      { status: 201, requestId }
    );
  } catch (error) {
    if (error instanceof MercadoPagoApiError) {
      return secureJsonResponse(
        { error: `Gateway recusou o vínculo do cartão: ${error.message}` },
        { status: 400, requestId }
      );
    }
    return secureJsonResponse(
      { error: "Erro ao salvar cartão tokenizado." },
      { status: 500, requestId }
    );
  }
}
