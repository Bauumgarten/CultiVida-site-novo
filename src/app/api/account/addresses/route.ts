import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { extractClientIp } from "@/lib/security/rate-limit";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";
import { addressInputSchema } from "@/lib/validators/schemas";

export async function GET(request: NextRequest) {
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const addresses = await prisma.address.findMany({
      where: { userId: claims.sub },
      orderBy: [{ isDefaultShipping: "desc" }, { createdAt: "desc" }],
    });

    return secureJsonResponse({ addresses });
  } catch {
    return secureJsonResponse({ error: "Erro ao listar endereços." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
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

  const parsed = addressInputSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      {
        error: "Verifique os campos do endereço.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 422 }
    );
  }

  try {
    const count = await prisma.address.count({ where: { userId: claims.sub } });
    if (count >= 10) {
      return secureJsonResponse(
        { error: "Limite máximo de 10 endereços por conta atingido." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const makeDefaultShipping = count === 0 || input.isDefaultShipping;
    const makeDefaultBilling = count === 0 || input.isDefaultBilling;

    const created = await prisma.$transaction(async (tx) => {
      if (makeDefaultShipping) {
        await tx.address.updateMany({
          where: { userId: claims.sub },
          data: { isDefaultShipping: false },
        });
      }
      if (makeDefaultBilling) {
        await tx.address.updateMany({
          where: { userId: claims.sub },
          data: { isDefaultBilling: false },
        });
      }

      return tx.address.create({
        data: {
          userId: claims.sub,
          label: input.label,
          recipientName: input.recipientName,
          cep: input.cep,
          street: input.street,
          number: input.number,
          complement: input.complement || null,
          neighborhood: input.neighborhood,
          city: input.city,
          state: input.state,
          ibgeCode: input.ibgeCode || null,
          reference: input.reference || null,
          isDefaultShipping: makeDefaultShipping,
          isDefaultBilling: makeDefaultBilling,
        },
      });
    });

    await recordAuditLog({
      userId: claims.sub,
      action: "ADDRESS_CREATED",
      severity: "INFO",
      entityType: "Address",
      entityId: created.id,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      metadata: { city: created.city, state: created.state, cep: created.cep },
    });

    return secureJsonResponse(
      { message: "Endereço adicionado com sucesso.", address: created },
      { status: 201 }
    );
  } catch {
    return secureJsonResponse({ error: "Erro ao salvar endereço." }, { status: 500 });
  }
}
