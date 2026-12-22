import { type NextRequest, type NextResponse } from "next/server";
import { recordAuditLog } from "@/lib/security/audit";
import type { AccessTokenClaims, AppUserRole } from "@/lib/security/jwt";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  getRequestSessionClaims,
  resolveRequestId,
  secureJsonResponse,
} from "@/lib/security/session";

export type RbacCheckResult =
  | { ok: true; claims: AccessTokenClaims; requestId: string }
  | { ok: false; response: NextResponse };

/**
 * Guardião RBAC server-side rigoroso para rotas protegidas.
 * Registra tentativas não autorizadas de escalonamento de papel em `AuditLog`.
 */
export async function requireRole(
  request: NextRequest,
  allowedRoles: readonly AppUserRole[]
): Promise<RbacCheckResult> {
  const requestId = resolveRequestId(request);
  const claims = await getRequestSessionClaims(request);

  if (!claims?.sub) {
    return {
      ok: false,
      response: secureJsonResponse(
        { error: "Autenticação necessária para acessar este recurso." },
        { status: 401, requestId }
      ),
    };
  }

  if (!allowedRoles.includes(claims.role)) {
    await recordAuditLog({
      userId: claims.sub,
      action: "SECURITY_VIOLATION_BLOCKED",
      severity: "WARNING",
      entityType: "RBAC",
      entityId: request.nextUrl.pathname,
      ipAddress: extractClientIp(request.headers),
      userAgent: request.headers.get("user-agent"),
      requestId,
      metadata: {
        reason: "FORBIDDEN_ROLE_ACCESS",
        actorRole: claims.role,
        requiredRoles: [...allowedRoles],
      },
    });

    return {
      ok: false,
      response: secureJsonResponse(
        { error: "Acesso negado para o seu perfil de permissão (RBAC)." },
        { status: 403, requestId }
      ),
    };
  }

  return { ok: true, claims, requestId };
}
