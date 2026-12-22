import crypto from "node:crypto";
import { getServerEnv } from "@/lib/env";

const MP_API_BASE = "https://api.mercadopago.com";

export class MercadoPagoApiError extends Error {
  public readonly statusCode: number;
  public readonly mpCode?: string;

  constructor(message: string, statusCode: number, mpCode?: string) {
    super(message);
    this.name = "MercadoPagoApiError";
    this.statusCode = statusCode;
    this.mpCode = mpCode;
  }
}

export interface MpCustomerInput {
  email: string;
  fullName: string;
  documentType: "CPF" | "CNPJ";
  documentNumber: string;
  phoneDigits: string;
}

export interface MpSavedCardResponse {
  mpCardId: string;
  paymentMethodId: string;
  brand: string;
  issuerId?: string;
  last4: string;
  firstSix?: string;
  expMonth: number;
  expYear: number;
  cardholderName: string;
}

export interface MpPaymentCreateInput {
  idempotencyKey: string;
  orderNumber: string;
  amountInCents: number;
  description: string;
  payer: {
    email: string;
    fullName: string;
    documentType: "CPF" | "CNPJ";
    documentNumber: string;
    mpCustomerId?: string | null;
  };
  method: "CREDIT_CARD" | "PIX";
  card?: {
    token: string;
    paymentMethodId: string;
    issuerId?: string;
    installments: number;
  };
}

export interface MpPaymentResult {
  mpPaymentId: string;
  mpStatus: "pending" | "in_process" | "approved" | "rejected" | "cancelled" | "refunded" | "charged_back";
  mpStatusDetail: string;
  paymentMethodId: string;
  issuerId?: string;
  cardLast4?: string;
  cardBrand?: string;
  installments: number;
  installmentAmountInCents?: number;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  pixTicketUrl?: string;
  pixExpiresAt?: Date;
}

function isPlaceholderTestCredential(accessToken: string): boolean {
  return (
    accessToken.startsWith("TEST-0000000000000000") ||
    accessToken.includes("cultivida-dev-token")
  );
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/);
  const firstName = parts[0] ?? "Cliente";
  const lastName = parts.slice(1).join(" ") || "CultiVida";
  return { firstName, lastName };
}

async function mpRequest<T>(params: {
  path: string;
  method: "GET" | "POST" | "DELETE";
  body?: Record<string, unknown>;
  idempotencyKey?: string;
}): Promise<T> {
  const env = getServerEnv();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };
  if (params.idempotencyKey) {
    headers["X-Idempotency-Key"] = params.idempotencyKey;
  }

  const response = await fetch(`${MP_API_BASE}${params.path}`, {
    method: params.method,
    headers,
    body: params.body ? JSON.stringify(params.body) : undefined,
    cache: "no-store",
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const causeMsg =
      typeof data.message === "string"
        ? data.message
        : "Falha de comunicação com o gateway Mercado Pago.";
    const causeCode =
      Array.isArray(data.cause) &&
      data.cause[0] &&
      typeof (data.cause[0] as Record<string, unknown>).code !== "undefined"
        ? String((data.cause[0] as Record<string, unknown>).code)
        : undefined;
    throw new MercadoPagoApiError(causeMsg, response.status, causeCode);
  }

  return data as T;
}

/**
 * Cria ou recupera um Customer no cofre do Mercado Pago (`/v1/customers`).
 */
export async function ensureMercadoPagoCustomer(
  input: MpCustomerInput
): Promise<string> {
  const env = getServerEnv();

  // Modo Sandbox Local determinístico apenas quando credencial de exemplo ainda não foi substituída
  if (env.NODE_ENV !== "production" && isPlaceholderTestCredential(env.MP_ACCESS_TOKEN)) {
    const hash = crypto
      .createHash("sha256")
      .update(input.email)
      .digest("hex")
      .slice(0, 14);
    return `mp_sandbox_cust_${hash}`;
  }

  const search = await mpRequest<{
    results?: Array<{ id?: string | number }>;
  }>({
    path: `/v1/customers/search?email=${encodeURIComponent(input.email)}`,
    method: "GET",
  });

  const existingId = search.results?.[0]?.id;
  if (existingId) {
    return String(existingId);
  }

  const { firstName, lastName } = splitFullName(input.fullName);
  const created = await mpRequest<{ id: string | number }>({
    path: "/v1/customers",
    method: "POST",
    idempotencyKey: crypto.randomUUID(),
    body: {
      email: input.email,
      first_name: firstName,
      last_name: lastName,
      identification: {
        type: input.documentType,
        number: input.documentNumber,
      },
      phone: {
        area_code: input.phoneDigits.slice(0, 2),
        number: input.phoneDigits.slice(2),
      },
    },
  });

  return String(created.id);
}

/**
 * Vincula um `card_token` (gerado no browser) ao Customer no cofre do Mercado Pago.
 */
export async function saveCardToMercadoPagoCustomer(params: {
  mpCustomerId: string;
  token: string;
  fallbackMeta: {
    paymentMethodId: string;
    issuerId?: string;
    cardholderName: string;
    last4: string;
    firstSix?: string;
    expMonth: number;
    expYear: number;
  };
}): Promise<MpSavedCardResponse> {
  const env = getServerEnv();

  if (env.NODE_ENV !== "production" && isPlaceholderTestCredential(env.MP_ACCESS_TOKEN)) {
    const cardRef = crypto
      .createHash("sha256")
      .update(`${params.mpCustomerId}:${params.token}`)
      .digest("hex")
      .slice(0, 16);
    return {
      mpCardId: `mp_sandbox_card_${cardRef}`,
      paymentMethodId: params.fallbackMeta.paymentMethodId,
      brand: params.fallbackMeta.paymentMethodId.toUpperCase(),
      issuerId: params.fallbackMeta.issuerId,
      last4: params.fallbackMeta.last4,
      firstSix: params.fallbackMeta.firstSix,
      expMonth: params.fallbackMeta.expMonth,
      expYear: params.fallbackMeta.expYear,
      cardholderName: params.fallbackMeta.cardholderName,
    };
  }

  const card = await mpRequest<{
    id: string | number;
    last_four_digits?: string;
    first_six_digits?: string;
    expiration_month?: number;
    expiration_year?: number;
    payment_method?: { id?: string; name?: string };
    issuer?: { id?: string | number };
    cardholder?: { name?: string };
  }>({
    path: `/v1/customers/${encodeURIComponent(params.mpCustomerId)}/cards`,
    method: "POST",
    idempotencyKey: crypto.randomUUID(),
    body: {
      token: params.token,
      ...(params.fallbackMeta.issuerId ? { issuer_id: params.fallbackMeta.issuerId } : {}),
      payment_method_id: params.fallbackMeta.paymentMethodId,
    },
  });

  return {
    mpCardId: String(card.id),
    paymentMethodId: card.payment_method?.id ?? params.fallbackMeta.paymentMethodId,
    brand: card.payment_method?.name ?? params.fallbackMeta.paymentMethodId.toUpperCase(),
    issuerId: card.issuer?.id ? String(card.issuer.id) : params.fallbackMeta.issuerId,
    last4: card.last_four_digits ?? params.fallbackMeta.last4,
    firstSix: card.first_six_digits ?? params.fallbackMeta.firstSix,
    expMonth: card.expiration_month ?? params.fallbackMeta.expMonth,
    expYear: card.expiration_year ?? params.fallbackMeta.expYear,
    cardholderName: card.cardholder?.name ?? params.fallbackMeta.cardholderName,
  };
}

/**
 * Remove cartão do cofre Customer & Cards do Mercado Pago.
 */
export async function deleteCardFromMercadoPagoCustomer(params: {
  mpCustomerId: string;
  mpCardId: string;
}): Promise<void> {
  const env = getServerEnv();
  if (
    (env.NODE_ENV !== "production" && isPlaceholderTestCredential(env.MP_ACCESS_TOKEN)) ||
    params.mpCardId.startsWith("mp_sandbox_card_")
  ) {
    return;
  }

  await mpRequest<Record<string, unknown>>({
    path: `/v1/customers/${encodeURIComponent(params.mpCustomerId)}/cards/${encodeURIComponent(
      params.mpCardId
    )}`,
    method: "DELETE",
  });
}

/**
 * Cria pagamento no Mercado Pago (`/v1/payments`) com `X-Idempotency-Key`
 * suportando Cartão de Crédito parcelado e PIX Instantâneo (QR Code + Copia e Cola).
 */
export async function createMercadoPagoPayment(
  input: MpPaymentCreateInput
): Promise<MpPaymentResult> {
  const env = getServerEnv();
  const transactionAmount = Number((input.amountInCents / 100).toFixed(2));
  const { firstName, lastName } = splitFullName(input.payer.fullName);

  // Simulador determinístico local caso o desenvolvedor ainda não tenha inserido MP_ACCESS_TOKEN real
  if (env.NODE_ENV !== "production" && isPlaceholderTestCredential(env.MP_ACCESS_TOKEN)) {
    const simId = `${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;

    if (input.method === "PIX") {
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      const pixEmv = `00020126580014br.gov.bcb.pix0136cultivida-pix-${input.orderNumber.toLowerCase()}520400005303986540${transactionAmount.toFixed(
        2
      )}5802BR5913CULTIVIDA BR6009SAO PAULO62070503***6304ABCD`;
      const svgQr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><rect width="200" height="200" fill="#FFFFFF"/><rect x="16" y="16" width="52" height="52" fill="#111C16"/><rect x="24" y="24" width="36" height="36" fill="#FFFFFF"/><rect x="32" y="32" width="20" height="20" fill="#1F6E3A"/><rect x="132" y="16" width="52" height="52" fill="#111C16"/><rect x="140" y="24" width="36" height="36" fill="#FFFFFF"/><rect x="148" y="32" width="20" height="20" fill="#1F6E3A"/><rect x="16" y="132" width="52" height="52" fill="#111C16"/><rect x="24" y="140" width="36" height="36" fill="#FFFFFF"/><rect x="32" y="148" width="20" height="20" fill="#1F6E3A"/><rect x="84" y="24" width="12" height="12" fill="#111C16"/><rect x="104" y="36" width="12" height="12" fill="#111C16"/><rect x="80" y="76" width="40" height="40" rx="6" fill="#1F6E3A"/><text x="100" y="101" text-anchor="middle" fill="#FFFFFF" font-family="sans-serif" font-size="13" font-weight="bold">PIX</text><rect x="84" y="132" width="16" height="16" fill="#111C16"/><rect x="116" y="148" width="20" height="20" fill="#111C16"/><rect x="152" y="136" width="24" height="12" fill="#111C16"/><rect x="144" y="164" width="32" height="16" fill="#1F6E3A"/></svg>`;

      return {
        mpPaymentId: simId,
        mpStatus: "pending",
        mpStatusDetail: "pending_waiting_transfer",
        paymentMethodId: "pix",
        installments: 1,
        pixQrCode: pixEmv,
        pixQrCodeBase64: Buffer.from(svgQr, "utf8").toString("base64"),
        pixExpiresAt: expiresAt,
      };
    }

    const installments = input.card?.installments ?? 1;
    return {
      mpPaymentId: simId,
      mpStatus: "approved",
      mpStatusDetail: "accredited",
      paymentMethodId: input.card?.paymentMethodId ?? "visa",
      issuerId: input.card?.issuerId,
      cardBrand: (input.card?.paymentMethodId ?? "visa").toUpperCase(),
      installments,
      installmentAmountInCents: Math.ceil(input.amountInCents / installments),
    };
  }

  const notificationUrl = env.MP_NOTIFICATION_URL;
  const pixExpires = new Date(Date.now() + 30 * 60 * 1000);

  const payload: Record<string, unknown> =
    input.method === "PIX"
      ? {
          transaction_amount: transactionAmount,
          description: input.description,
          payment_method_id: "pix",
          external_reference: input.orderNumber,
          date_of_expiration: pixExpires.toISOString(),
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          payer: {
            email: input.payer.email,
            first_name: firstName,
            last_name: lastName,
            identification: {
              type: input.payer.documentType,
              number: input.payer.documentNumber,
            },
          },
        }
      : {
          transaction_amount: transactionAmount,
          token: input.card!.token,
          description: input.description,
          installments: input.card!.installments,
          payment_method_id: input.card!.paymentMethodId,
          ...(input.card?.issuerId ? { issuer_id: Number(input.card.issuerId) || input.card.issuerId } : {}),
          external_reference: input.orderNumber,
          statement_descriptor: "CULTIVIDA",
          binary_mode: false,
          ...(notificationUrl ? { notification_url: notificationUrl } : {}),
          payer: {
            email: input.payer.email,
            first_name: firstName,
            last_name: lastName,
            identification: {
              type: input.payer.documentType,
              number: input.payer.documentNumber,
            },
          },
        };

  const mpRes = await mpRequest<{
    id: string | number;
    status: MpPaymentResult["mpStatus"];
    status_detail?: string;
    payment_method_id?: string;
    issuer_id?: string | number;
    installments?: number;
    transaction_details?: { installment_amount?: number };
    card?: { last_four_digits?: string };
    point_of_interaction?: {
      transaction_data?: {
        qr_code?: string;
        qr_code_base64?: string;
        ticket_url?: string;
      };
    };
    date_of_expiration?: string;
  }>({
    path: "/v1/payments",
    method: "POST",
    idempotencyKey: input.idempotencyKey,
    body: payload,
  });

  const txData = mpRes.point_of_interaction?.transaction_data;

  return {
    mpPaymentId: String(mpRes.id),
    mpStatus: mpRes.status,
    mpStatusDetail: mpRes.status_detail ?? "unknown",
    paymentMethodId: mpRes.payment_method_id ?? (input.method === "PIX" ? "pix" : input.card!.paymentMethodId),
    issuerId: mpRes.issuer_id ? String(mpRes.issuer_id) : input.card?.issuerId,
    cardLast4: mpRes.card?.last_four_digits,
    cardBrand: mpRes.payment_method_id?.toUpperCase(),
    installments: mpRes.installments ?? 1,
    installmentAmountInCents: mpRes.transaction_details?.installment_amount
      ? Math.round(mpRes.transaction_details.installment_amount * 100)
      : undefined,
    pixQrCode: txData?.qr_code,
    pixQrCodeBase64: txData?.qr_code_base64,
    pixTicketUrl: txData?.ticket_url,
    pixExpiresAt: mpRes.date_of_expiration ? new Date(mpRes.date_of_expiration) : undefined,
  };
}

/**
 * Consulta pagamento diretamente na API oficial do Mercado Pago (`GET /v1/payments/{id}`)
 * como fonte da verdade durante o processamento de webhooks.
 */
export async function fetchMercadoPagoPaymentById(mpPaymentId: string): Promise<{
  id: string;
  status: MpPaymentResult["mpStatus"];
  statusDetail: string;
  externalReference?: string;
  transactionAmountInCents: number;
}> {
  const mpRes = await mpRequest<{
    id: string | number;
    status: MpPaymentResult["mpStatus"];
    status_detail?: string;
    external_reference?: string;
    transaction_amount?: number;
  }>({
    path: `/v1/payments/${encodeURIComponent(mpPaymentId)}`,
    method: "GET",
  });

  return {
    id: String(mpRes.id),
    status: mpRes.status,
    statusDetail: mpRes.status_detail ?? "unknown",
    externalReference: mpRes.external_reference,
    transactionAmountInCents: Math.round((mpRes.transaction_amount ?? 0) * 100),
  };
}

/**
 * Valida assinatura criptográfica oficial de Webhooks do Mercado Pago (`x-signature` HMAC-SHA256).
 * Formato do header: `ts=1704908010,v1=618c853452...`
 * Template do manifesto oficial MP: `id:[data.id_url];request-id:[x-request-id];ts:[ts];`
 */
export function verifyMercadoPagoWebhookSignature(params: {
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  secret?: string;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): { valid: boolean; reason?: string; timestamp?: number } {
  if (!params.xSignature || !params.xRequestId || !params.dataId) {
    return { valid: false, reason: "Cabeçalhos x-signature, x-request-id ou data.id ausentes." };
  }

  const secret = params.secret ?? getServerEnv().MP_WEBHOOK_SECRET;
  const parts = params.xSignature.split(",");
  let tsValue: string | null = null;
  let v1Value: string | null = null;

  for (const part of parts) {
    const [rawK, rawV] = part.split("=", 2);
    const k = rawK?.trim();
    const v = rawV?.trim();
    if (k === "ts" && v) tsValue = v;
    if (k === "v1" && v) v1Value = v;
  }

  if (!tsValue || !v1Value || !/^\d+$/.test(tsValue) || !/^[0-9a-fA-F]{64}$/.test(v1Value)) {
    return { valid: false, reason: "Formato de x-signature malformado." };
  }

  const tsNum = Number(tsValue);
  const nowSeconds = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const tolerance = params.toleranceSeconds ?? 300;

  if (Math.abs(nowSeconds - tsNum) > tolerance) {
    return { valid: false, reason: "Timestamp do webhook fora da janela anti-replay (300s).", timestamp: tsNum };
  }

  // Segundo a documentação oficial do Mercado Pago, IDs alfanuméricos devem ser convertidos para minúsculas no manifesto
  const normalizedDataId = params.dataId.trim().toLowerCase();
  const manifest = `id:${normalizedDataId};request-id:${params.xRequestId.trim()};ts:${tsValue};`;

  const computedHex = crypto
    .createHmac("sha256", secret)
    .update(manifest, "utf8")
    .digest("hex");

  const expectedBuf = Buffer.from(computedHex, "hex");
  const receivedBuf = Buffer.from(v1Value.toLowerCase(), "hex");

  if (
    expectedBuf.length !== receivedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, receivedBuf)
  ) {
    return { valid: false, reason: "Assinatura HMAC-SHA256 inválida.", timestamp: tsNum };
  }

  return { valid: true, timestamp: tsNum };
}
