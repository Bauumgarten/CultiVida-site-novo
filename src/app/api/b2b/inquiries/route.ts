import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";
import { maskDocumentForDisplay } from "@/lib/validators/cpf-cnpj";
import { b2bInquirySchema } from "@/lib/validators/schemas";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401, requestId });
  }

  try {
    const isStaff = claims.role === "OPERATOR" || claims.role === "ADMIN";
    const inquiries = await prisma.b2BInquiry.findMany({
      where: isStaff ? {} : { OR: [{ userId: claims.sub }, { email: claims.email }] },
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        documents: {
          orderBy: { createdAt: "desc" },
        },
      },
    });

    return secureJsonResponse({ inquiries }, { requestId });
  } catch {
    return secureJsonResponse({ inquiries: [] }, { requestId });
  }
}

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({ key: `b2b:inquiry:${ip}`, limit: 6, windowMs: 900_000 });
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Limite de solicitações B2B atingido. Aguarde alguns minutos." },
      { status: 429, requestId }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = b2bInquirySchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Verifique os dados comerciais e o CNPJ informado.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  const claims = await getRequestSessionClaims(request);

  try {
    const created = await prisma.b2BInquiry.create({
      data: {
        userId: claims?.sub ?? null,
        companyName: parsed.data.companyName,
        tradeName: parsed.data.tradeName || null,
        cnpj: parsed.data.cnpj,
        stateRegistration: parsed.data.stateRegistration || null,
        contactName: parsed.data.contactName,
        email: parsed.data.email,
        whatsapp: parsed.data.whatsapp,
        city: parsed.data.city,
        state: parsed.data.state,
        businessSegment: parsed.data.businessSegment,
        estimatedMonthlyJars: parsed.data.estimatedMonthlyJars,
        message: parsed.data.message || null,
        ipAddress: ip,
      },
    });

    await recordAuditLog({
      userId: claims?.sub ?? null,
      action: "B2B_INQUIRY_CREATED",
      severity: "INFO",
      entityType: "B2BInquiry",
      entityId: created.id,
      ipAddress: ip,
      requestId,
      metadata: {
        maskedCnpj: maskDocumentForDisplay(created.cnpj),
        city: created.city,
        state: created.state,
        estimatedMonthlyJars: created.estimatedMonthlyJars,
      },
    });

    return secureJsonResponse(
      {
        message:
          "Solicitação B2B recebida pelo comercial da Cultivida em Garibaldi/RS! Entraremos em contato com a tabela de revenda.",
        inquiry: {
          id: created.id,
          companyName: created.companyName,
          status: created.status,
          createdAt: created.createdAt,
        },
      },
      { status: 201, requestId }
    );
  } catch {
    return secureJsonResponse(
      { error: "Erro ao registrar solicitação B2B. Verifique a conexão com o banco." },
      { status: 500, requestId }
    );
  }
}
