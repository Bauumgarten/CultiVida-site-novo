import { type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { sha256Hex } from "@/lib/security/hash";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { REFRESH_TOKEN_COOKIE } from "@/lib/security/jwt";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  clearSessionCookies,
  getRequestSessionClaims,
  secureJsonResponse,
} from "@/lib/security/session";

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "unknown";
  const claims = await getRequestSessionClaims(request);
  const rawRefresh = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  try {
    if (rawRefresh) {
      const tokenHash = sha256Hex(rawRefresh);
      const tokenRecord = await prisma.refreshToken.findUnique({
        where: { tokenHash },
      });
      if (tokenRecord) {
        await prisma.refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId, revokedAt: null },
          data: { revokedAt: new Date(), revokeReason: "USER_LOGOUT" },
        });
      }
    }

    if (claims?.sub) {
      await recordAuditLog({
        userId: claims.sub,
        action: "AUTH_LOGOUT",
        severity: "INFO",
        entityType: "User",
        entityId: claims.sub,
        ipAddress: ip,
        userAgent,
      });
    }
  } catch {
    // Mesmo em falha de banco, garantimos a limpeza imediata dos cookies no navegador
  }

  const response = secureJsonResponse({ message: "Sessão encerrada com segurança." });
  clearSessionCookies(response);
  return response;
}
