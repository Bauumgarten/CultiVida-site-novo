import { type NextRequest } from "next/server";
import { recordAuditLog } from "@/lib/security/audit";
import { verifySameOriginRequest } from "@/lib/security/headers";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
  buildSecureCookieOptions,
} from "@/lib/security/jwt";
import { extractClientIp } from "@/lib/security/rate-limit";
import {
  clearSessionCookies,
  rotateRefreshTokenSession,
  secureJsonResponse,
} from "@/lib/security/session";

export async function POST(request: NextRequest) {
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida." }, { status: 403 });
  }

  const rawRefresh = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!rawRefresh) {
    const res = secureJsonResponse({ error: "Refresh token ausente." }, { status: 401 });
    clearSessionCookies(res);
    return res;
  }

  const ip = extractClientIp(request.headers);
  const userAgent = request.headers.get("user-agent") ?? "unknown";

  try {
    const rotated = await rotateRefreshTokenSession({
      rawRefreshToken: rawRefresh,
      ipAddress: ip,
      userAgent,
    });

    if (!rotated.ok) {
      const res = secureJsonResponse({ error: rotated.reason }, { status: 401 });
      clearSessionCookies(res);
      return res;
    }

    await recordAuditLog({
      userId: rotated.user.id,
      action: "AUTH_TOKEN_REFRESHED",
      severity: "INFO",
      entityType: "User",
      entityId: rotated.user.id,
      ipAddress: ip,
      userAgent,
    });

    const response = secureJsonResponse({
      message: "Sessão renovada.",
      user: {
        id: rotated.user.id,
        fullName: rotated.user.fullName,
        email: rotated.user.email,
        role: rotated.user.role,
        totpEnabled: rotated.user.totpEnabled,
      },
    });

    response.cookies.set(
      ACCESS_TOKEN_COOKIE,
      rotated.newAccessToken,
      buildSecureCookieOptions(ACCESS_TOKEN_TTL_SECONDS)
    );
    response.cookies.set(
      REFRESH_TOKEN_COOKIE,
      rotated.newRawRefresh,
      buildSecureCookieOptions(REFRESH_TOKEN_TTL_SECONDS)
    );

    return response;
  } catch {
    return secureJsonResponse({ error: "Não foi possível renovar a sessão." }, { status: 500 });
  }
}
