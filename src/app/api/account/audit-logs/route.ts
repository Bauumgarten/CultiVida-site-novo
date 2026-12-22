import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getRequestSessionClaims, secureJsonResponse } from "@/lib/security/session";

export async function GET(request: NextRequest) {
  const claims = await getRequestSessionClaims(request);
  if (!claims?.sub) {
    return secureJsonResponse({ error: "Não autenticado." }, { status: 401 });
  }

  try {
    const logs = await prisma.auditLog.findMany({
      where: { userId: claims.sub },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: {
        id: true,
        action: true,
        severity: true,
        entityType: true,
        ipAddress: true,
        createdAt: true,
        metadata: true,
      },
    });

    return secureJsonResponse({ logs });
  } catch {
    return secureJsonResponse({ error: "Erro ao consultar atividades de segurança." }, { status: 500 });
  }
}
