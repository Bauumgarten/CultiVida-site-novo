import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";
import type { JWTPayload } from "jose";

export const ACCESS_TOKEN_COOKIE = "cultivida_at";
export const REFRESH_TOKEN_COOKIE = "cultivida_rt";
export const CSRF_TOKEN_COOKIE = "cultivida_csrf";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutos
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 dias

export type AppUserRole = "CUSTOMER" | "B2B_RESELLER" | "OPERATOR" | "ADMIN";

export interface AccessTokenClaims extends JWTPayload {
  sub: string;
  email: string;
  name: string;
  role: AppUserRole;
  totpEnabled: boolean;
}

const VALID_ROLES = new Set<AppUserRole>([
  "CUSTOMER",
  "B2B_RESELLER",
  "OPERATOR",
  "ADMIN",
]);

function getAccessKey(): Uint8Array {
  const secret =
    process.env.JWT_ACCESS_SECRET ??
    "dev_only_cultivida_jwt_access_secret_min_32_chars_safe_fallback";
  return new TextEncoder().encode(secret);
}

function getIssuer(): string {
  return process.env.JWT_ISSUER ?? "https://cultividabr.com.br";
}

function getAudience(): string {
  return process.env.JWT_AUDIENCE ?? "cultividabr-web";
}

export async function signAccessToken(payload: {
  userId: string;
  email: string;
  name: string;
  role: AppUserRole;
  totpEnabled: boolean;
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    totpEnabled: payload.totpEnabled,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(getIssuer())
    .setAudience(getAudience())
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(getAccessKey());
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessKey(), {
      issuer: getIssuer(),
      audience: getAudience(),
      algorithms: ["HS256"],
    });

    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.role !== "string" ||
      !VALID_ROLES.has(payload.role as AppUserRole)
    ) {
      return null;
    }

    return payload as AccessTokenClaims;
  } catch {
    return null;
  }
}

export function buildSecureCookieOptions(maxAgeSeconds: number) {
  const isProd = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: "strict" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
