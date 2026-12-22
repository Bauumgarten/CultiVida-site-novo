import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { recordAuditLog } from "@/lib/security/audit";
import { generateOpaqueToken, sha256Hex } from "@/lib/security/hash";
import { getSecurityHeaders } from "@/lib/security/headers";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_SECONDS,
  buildSecureCookieOptions,
  signAccessToken,
  verifyAccessToken,
  type AccessTokenClaims,
  type AppUserRole,
} from "@/lib/security/jwt";

export interface SessionSubject {
  id: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  totpEnabled: boolean;
}

export function resolveRequestId(request?: Request): string {
  const incoming = request?.headers.get("x-request-id")?.trim();
  if (incoming && /^[a-zA-Z0-9_-]{8,64}$/.test(incoming)) {
    return incoming;
  }
  return crypto.randomUUID();
}

export function secureJsonResponse<T>(
  body: T,
  init?: { status?: number; headers?: Record<string, string>; requestId?: string }
): NextResponse<T> {
  const requestId = init?.requestId ?? crypto.randomUUID();
  const response = NextResponse.json(body, { status: init?.status ?? 200 });
  const secHeaders = getSecurityHeaders();
  for (const [k, v] of Object.entries(secHeaders)) {
    response.headers.set(k, v);
  }
  response.headers.set("Cache-Control", "no-store, max-age=0");
  response.headers.set("X-Request-Id", requestId);
  if (init?.headers) {
    for (const [k, v] of Object.entries(init.headers)) {
      response.headers.set(k, v);
    }
  }
  return response;
}

export async function issueSessionForUser(params: {
  response: NextResponse;
  user: SessionSubject;
  ipAddress: string;
  userAgent: string;
  existingFamilyId?: string;
}): Promise<{ familyId: string; refreshTokenHash: string }> {
  const accessToken = await signAccessToken({
    userId: params.user.id,
    email: params.user.email,
    name: params.user.fullName,
    role: params.user.role,
    totpEnabled: params.user.totpEnabled,
  });

  const { rawToken, tokenHash } = generateOpaqueToken(36);
  const familyId = params.existingFamilyId ?? crypto.randomUUID();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  await prisma.refreshToken.create({
    data: {
      userId: params.user.id,
      tokenHash,
      familyId,
      ipAddress: params.ipAddress.slice(0, 64),
      userAgent: params.userAgent.slice(0, 512),
      expiresAt,
    },
  });

  params.response.cookies.set(
    ACCESS_TOKEN_COOKIE,
    accessToken,
    buildSecureCookieOptions(ACCESS_TOKEN_TTL_SECONDS)
  );
  params.response.cookies.set(
    REFRESH_TOKEN_COOKIE,
    rawToken,
    buildSecureCookieOptions(REFRESH_TOKEN_TTL_SECONDS)
  );

  return { familyId, refreshTokenHash: tokenHash };
}

export async function rotateRefreshTokenSession(params: {
  rawRefreshToken: string;
  ipAddress: string;
  userAgent: string;
}): Promise<
  | { ok: true; user: SessionSubject; newRawRefresh: string; newAccessToken: string }
  | { ok: false; reason: string }
> {
  const incomingHash = sha256Hex(params.rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash: incomingHash },
    include: { user: true },
  });

  if (!stored) {
    return { ok: false, reason: "Refresh token inválido." };
  }

  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { familyId: stored.familyId, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokeReason: "TOKEN_REUSE_DETECTED",
      },
    });

    await recordAuditLog({
      userId: stored.userId,
      action: "AUTH_TOKEN_REUSE_DETECTED",
      severity: "CRITICAL",
      entityType: "RefreshToken",
      entityId: stored.id,
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
      metadata: { familyId: stored.familyId },
    });

    return { ok: false, reason: "Sessão revogada por segurança." };
  }

  if (stored.expiresAt.getTime() <= Date.now()) {
    await prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), revokeReason: "EXPIRED" },
    });
    return { ok: false, reason: "Sessão expirada." };
  }

  if (stored.user.status === "SUSPENDED") {
    return { ok: false, reason: "Conta suspensa." };
  }

  const { rawToken: newRawRefresh, tokenHash: newHash } = generateOpaqueToken(36);
  const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: {
        revokedAt: new Date(),
        revokeReason: "ROTATED",
        replacedByTokenHash: newHash,
      },
    }),
    prisma.refreshToken.create({
      data: {
        userId: stored.userId,
        tokenHash: newHash,
        familyId: stored.familyId,
        ipAddress: params.ipAddress.slice(0, 64),
        userAgent: params.userAgent.slice(0, 512),
        expiresAt: newExpiresAt,
      },
    }),
  ]);

  const subject: SessionSubject = {
    id: stored.user.id,
    email: stored.user.email,
    fullName: stored.user.fullName,
    role: stored.user.role,
    totpEnabled: stored.user.totpEnabled,
  };

  const newAccessToken = await signAccessToken({
    userId: subject.id,
    email: subject.email,
    name: subject.fullName,
    role: subject.role,
    totpEnabled: subject.totpEnabled,
  });

  return {
    ok: true,
    user: subject,
    newRawRefresh,
    newAccessToken,
  };
}

export function clearSessionCookies(response: NextResponse): void {
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", {
    ...buildSecureCookieOptions(0),
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, "", {
    ...buildSecureCookieOptions(0),
    maxAge: 0,
  });
}

export async function getRequestSessionClaims(
  request: NextRequest
): Promise<AccessTokenClaims | null> {
  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) {
    return null;
  }
  return verifyAccessToken(accessToken);
}

export async function getServerSessionClaims(): Promise<AccessTokenClaims | null> {
  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  if (!accessToken) {
    return null;
  }
  return verifyAccessToken(accessToken);
}
