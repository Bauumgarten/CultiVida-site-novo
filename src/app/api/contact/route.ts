import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";
import { stripNonDigits } from "@/lib/validators/cpf-cnpj";
import { contactMessageSchema } from "@/lib/validators/schemas";

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({ key: `contact:${ip}`, limit: 6, windowMs: 600_000 });
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitas mensagens enviadas. Aguarde alguns minutos." },
      { status: 429, requestId }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = contactMessageSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Verifique os campos da mensagem.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422, requestId }
    );
  }

  try {
    const msg = await prisma.contactMessage.create({
      data: {
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        phone: parsed.data.phone ? stripNonDigits(parsed.data.phone).slice(0, 20) : null,
        subject: parsed.data.subject,
        message: parsed.data.message,
        ipAddress: ip,
      },
    });

    await recordAuditLog({
      action: "CONTACT_MESSAGE_CREATED",
      severity: "INFO",
      entityType: "ContactMessage",
      entityId: msg.id,
      ipAddress: ip,
      requestId,
      metadata: { subject: msg.subject },
    });

    return secureJsonResponse(
      {
        message:
          "Mensagem recebida pela equipe Cultivida em Garibaldi/RS! Retornaremos em breve.",
      },
      { status: 201, requestId }
    );
  } catch {
    return secureJsonResponse(
      {
        error:
          "Não foi possível registrar a mensagem no banco agora. Fale conosco pelo WhatsApp +55 54 99457-6161.",
      },
      { status: 500, requestId }
    );
  }
}
