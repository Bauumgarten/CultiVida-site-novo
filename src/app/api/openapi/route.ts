import { type NextRequest } from "next/server";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";

export async function GET(request: NextRequest) {
  const requestId = resolveRequestId(request);

  const spec = {
    openapi: "3.1.0",
    info: {
      title: `${CULTIVIDA_BRAND.legalName} — E-Commerce, B2B & Operations API`,
      version: "2.0.0",
      description:
        "Contratos REST protegidos sob OWASP ASVS L2, PCI-DSS Zero-PAN, RBAC 4 papéis e LGPD.",
      contact: {
        name: CULTIVIDA_BRAND.legalName,
        email: CULTIVIDA_BRAND.email,
        url: `https://${CULTIVIDA_BRAND.domain}`,
      },
    },
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "cultivida_at",
        },
      },
    },
    paths: {
      "/api/health": { get: { summary: "Diagnóstico PostgreSQL, Redis, Storage e Gateway" } },
      "/api/catalog/products": { get: { summary: "Catálogo Cultivida com preços Cartão/Boleto e Pix (-3%)" } },
      "/api/blog": { get: { summary: "Artigos publicados do Blog Cultivida" } },
      "/api/b2b/inquiries": {
        get: { summary: "Listagem B2B (B2B_RESELLER, OPERATOR, ADMIN)" },
        post: { summary: "Credenciamento comercial 'Oi, Lojista!' com validação CNPJ Módulo 11" },
      },
      "/api/b2b/documents": {
        get: { summary: "Documentos fiscais enviados pelo lojista B2B" },
        post: { summary: "Upload privado validado por magic bytes (NF PDF/XML, Cartão CNPJ, IE)" },
      },
      "/api/auth/register": { post: { summary: "Abertura de conta Argon2id + ViaCEP + Sessão HttpOnly" } },
      "/api/auth/login": { post: { summary: "Autenticação Argon2id + 2FA TOTP" } },
      "/api/auth/refresh": { post: { summary: "Rotação de Refresh Token com revogação por reuso" } },
      "/api/account/cards": {
        get: { summary: "Carteira PCI-DSS (8 bandeiras)" },
        post: { summary: "Vínculo de cartão tokenizado (Zero PAN/CVV)" },
      },
      "/api/account/orders": { get: { summary: "Pedidos, timeline, rastreio e comprovantes" } },
      "/api/account/orders/{orderId}/confirm-address": {
        post: { summary: "Confirmação de endereço pelo cliente antes de SHIPPED" },
      },
      "/api/account/orders/{orderId}/address-change": {
        post: { summary: "Solicitação de alteração pré-envio com recálculo de CEP" },
      },
      "/api/account/orders/{orderId}/proof": {
        post: { summary: "Upload privado de comprovante manual (PENDING_REVIEW)" },
      },
      "/api/account/orders/{orderId}/confirm-delivery": {
        post: { summary: "Confirmação de recebimento (SHIPPED -> DELIVERED)" },
      },
      "/api/notifications": {
        get: { summary: "Central de notificações In-App + contador de não lidas" },
        patch: { summary: "Marcação de leitura" },
      },
      "/api/operations/orders": {
        get: { summary: "Fila operacional de expedição e revisão (OPERATOR / ADMIN)" },
      },
      "/api/operations/orders/{orderId}/fulfill": {
        post: { summary: "Revisão de comprovante/endereço, NF, rastreio e 'Marcar como enviado'" },
      },
      "/api/uploads/{objectId}/presign": {
        get: { summary: "Emite Presigned URL HMAC de 120s após autorização RBAC" },
      },
      "/api/checkout/quote": { post: { summary: "Cálculo server-side de Pix (-3%), frete regional e 3x sem juros" } },
      "/api/checkout/create": { post: { summary: "Criação atômica (SELECT FOR UPDATE) com Idempotency-Key" } },
      "/api/webhooks/payments": { post: { summary: "Webhook idempotente assinado HMAC-SHA256" } },
    },
  };

  return secureJsonResponse(spec, { requestId });
}
