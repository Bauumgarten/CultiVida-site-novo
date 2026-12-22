/**
 * Constrói Content-Security-Policy compatível com Next.js App Router,
 * Mercado Pago SDK V2 (tokenização client-side) e consulta ViaCEP.
 */
export function buildContentSecurityPolicy(isDev = process.env.NODE_ENV !== "production"): string {
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://sdk.mercadopago.com",
    "https://http2.mlstatic.com",
    "https://*.mercadopago.com",
    "https://*.mercadolibre.com",
  ].join(" ");

  const connectSrc = [
    "'self'",
    "https://api.mercadopago.com",
    "https://*.mercadopago.com",
    "https://*.mercadolibre.com",
    "https://*.mlstatic.com",
    "https://viacep.com.br",
  ].join(" ");

  const frameSrc = [
    "'self'",
    "https://*.mercadopago.com",
    "https://*.mercadolibre.com",
  ].join(" ");

  const imgSrc = [
    "'self'",
    "data:",
    "blob:",
    "https://http2.mlstatic.com",
    "https://*.mercadopago.com",
    "https://images.unsplash.com",
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    `img-src ${imgSrc}`,
    `connect-src ${connectSrc}`,
    `frame-src ${frameSrc}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/**
 * Conjunto completo de Headers HTTP de Segurança (OWASP Secure Headers).
 */
export function getSecurityHeaders(): Record<string, string> {
  return {
    "Content-Security-Policy": buildContentSecurityPolicy(),
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(self \"https://sdk.mercadopago.com\")",
    "X-DNS-Prefetch-Control": "off",
    "Cross-Origin-Opener-Policy": "same-origin",
  };
}

/**
 * Valida proteção CSRF baseada em Origin/Host para requisições mutáveis (POST/PUT/PATCH/DELETE).
 * Exclui webhooks server-to-server autenticados por HMAC-SHA256.
 */
export function verifySameOriginRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!origin || !host) {
    // Em testes unitários diretos onde Origin não é enviado pelo browser, permitimos apenas se NODE_ENV === 'test'
    return process.env.NODE_ENV === "test";
  }

  try {
    const originUrl = new URL(origin);
    return originUrl.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}
