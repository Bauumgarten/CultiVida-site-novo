import { NextResponse, type NextRequest } from "next/server";
import { getSecurityHeaders } from "@/lib/security/headers";
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  verifyAccessToken,
} from "@/lib/security/jwt";

const PROTECTED_PAGE_PREFIXES = ["/conta", "/operacao"];
const PROTECTED_API_PREFIXES = [
  "/api/account",
  "/api/operations",
  "/api/notifications",
  "/api/uploads",
  "/api/checkout/create",
  "/api/checkout/status",
];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const securityHeaders = getSecurityHeaders();

  // Exceção controlada para download pré-assinado validado por HMAC-SHA256
  if (pathname === "/api/uploads/download") {
    const res = NextResponse.next();
    Object.entries(securityHeaders).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }

  const isProtectedPage = PROTECTED_PAGE_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );
  const isProtectedApi = PROTECTED_API_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix)
  );

  if (isProtectedPage || isProtectedApi) {
    const accessCookie = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
    const refreshCookie = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
    const verified = accessCookie ? await verifyAccessToken(accessCookie) : null;

    if (!verified && !refreshCookie) {
      if (isProtectedApi) {
        const res = NextResponse.json(
          { error: "Sessão expirada ou não autenticada." },
          { status: 401 }
        );
        Object.entries(securityHeaders).forEach(([k, v]) => res.headers.set(k, v));
        return res;
      }

      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      const redirectRes = NextResponse.redirect(loginUrl);
      Object.entries(securityHeaders).forEach(([k, v]) => redirectRes.headers.set(k, v));
      return redirectRes;
    }

    // Enforcement RBAC de borda para o Painel Operacional (/operacao e /api/operations)
    if (
      verified &&
      (pathname.startsWith("/operacao") || pathname.startsWith("/api/operations")) &&
      verified.role !== "OPERATOR" &&
      verified.role !== "ADMIN"
    ) {
      if (isProtectedApi) {
        const res = NextResponse.json(
          { error: "Acesso restrito à equipe operacional da Cultivida." },
          { status: 403 }
        );
        Object.entries(securityHeaders).forEach(([k, v]) => res.headers.set(k, v));
        return res;
      }

      const redirectRes = NextResponse.redirect(new URL("/conta", request.url));
      Object.entries(securityHeaders).forEach(([k, v]) => redirectRes.headers.set(k, v));
      return redirectRes;
    }
  }

  const response = NextResponse.next();
  Object.entries(securityHeaders).forEach(([key, value]) => {
    response.headers.set(key, value);
  });

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
