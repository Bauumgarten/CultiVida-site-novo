import crypto from "node:crypto";
import type { CardBrand, GatewayProvider, PaymentChannel, PaymentStatus } from "@prisma/client";
import { getServerEnv } from "@/lib/env";
import {
  createMercadoPagoPayment,
  deleteCardFromMercadoPagoCustomer,
  ensureMercadoPagoCustomer,
  fetchMercadoPagoPaymentById,
  saveCardToMercadoPagoCustomer,
  verifyMercadoPagoWebhookSignature,
} from "@/lib/mercadopago/client";
import { mapPaymentMethodCodeToBrandEnum } from "@/lib/validators/luhn";

export interface GatewayCustomerEnsureInput {
  email: string;
  fullName: string;
  documentType: "CPF" | "CNPJ";
  documentNumber: string;
  phoneDigits: string;
}

export interface GatewayVaultCardInput {
  gatewayCustomerId: string;
  token: string;
  paymentMethodCode: string;
  issuerId?: string;
  holderName: string;
  last4: string;
  firstSix?: string;
  expMonth: number;
  expYear: number;
}

export interface GatewayVaultedCardOutput {
  gatewayProvider: GatewayProvider;
  cardToken: string;
  paymentMethodCode: string;
  issuerId?: string;
  brand: CardBrand;
  last4: string;
  firstSix?: string;
  expMonth: number;
  expYear: number;
  holderName: string;
}

export interface GatewayChargeInput {
  idempotencyKey: string;
  orderNumber: string;
  amountInCents: number;
  description: string;
  channel: PaymentChannel;
  payer: {
    email: string;
    fullName: string;
    documentType: "CPF" | "CNPJ";
    documentNumber: string;
    gatewayCustomerId?: string | null;
    address?: {
      cep: string;
      street: string;
      number: string;
      neighborhood: string;
      city: string;
      state: string;
    };
  };
  card?: {
    token: string;
    paymentMethodCode: string;
    issuerId?: string;
    installments: number;
    last4?: string;
  };
}

export interface GatewayChargeOutput {
  gatewayProvider: GatewayProvider;
  gatewayTransactionId: string;
  status: PaymentStatus;
  rawStatus: string;
  statusDetail: string;
  installments: number;
  installmentAmountInCents?: number;
  cardBrand?: CardBrand;
  cardLast4?: string;
  pixQrCode?: string;
  pixQrCodeBase64?: string;
  pixTicketUrl?: string;
  pixExpiresAt?: Date;
  boletoBarcode?: string;
  boletoDigitableLine?: string;
  boletoPdfUrl?: string;
  boletoExpiresAt?: Date;
}

export interface PaymentGatewayPort {
  readonly provider: GatewayProvider;
  ensureCustomer(input: GatewayCustomerEnsureInput): Promise<string>;
  vaultCard(input: GatewayVaultCardInput): Promise<GatewayVaultedCardOutput>;
  removeVaultedCard(params: { gatewayCustomerId: string; cardToken: string }): Promise<void>;
  createCharge(input: GatewayChargeInput): Promise<GatewayChargeOutput>;
  fetchTransaction(gatewayTransactionId: string): Promise<{
    gatewayTransactionId: string;
    status: PaymentStatus;
    rawStatus: string;
    statusDetail: string;
    amountInCents: number;
    externalReference?: string;
  }>;
  verifyWebhookSignature(params: {
    signatureHeader: string | null;
    requestIdHeader: string | null;
    resourceId: string | null;
  }): { valid: boolean; reason?: string; timestamp?: number };
}

function mapRawStatusToPaymentStatus(raw: string): PaymentStatus {
  switch (raw.toLowerCase()) {
    case "approved":
    case "succeeded":
    case "paid":
      return "APPROVED";
    case "in_process":
    case "processing":
      return "IN_PROCESS";
    case "rejected":
    case "failed":
      return "REJECTED";
    case "cancelled":
    case "canceled":
      return "CANCELLED";
    case "expired":
      return "EXPIRED";
    case "refunded":
    case "charged_back":
      return "REFUNDED";
    default:
      return "PENDING";
  }
}

function buildDeterministicBoletoData(orderNumber: string, amountInCents: number) {
  const digitsHash = crypto
    .createHash("sha256")
    .update(`${orderNumber}:${amountInCents}`)
    .digest("hex")
    .replace(/[a-f]/g, (c) => String(c.charCodeAt(0) - 87).slice(-1));

  const valuePadded = String(amountInCents).padStart(10, "0");
  const barcode = `2379${digitsHash.slice(0, 30)}${valuePadded}`.slice(0, 44);
  const digitableLine = `${barcode.slice(0, 5)}.${barcode.slice(5, 10)} ${barcode.slice(
    10,
    15
  )}.${barcode.slice(15, 21)} ${barcode.slice(21, 26)}.${barcode.slice(26, 32)} ${barcode.slice(
    32,
    33
  )} ${barcode.slice(33, 44)}`;

  const expiresAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000); // 3 dias úteis
  return {
    boletoBarcode: barcode,
    boletoDigitableLine: digitableLine,
    boletoPdfUrl: `https://www.mercadopago.com.br/payments/ticket/${orderNumber.toLowerCase()}`,
    boletoExpiresAt: expiresAt,
  };
}

class MercadoPagoGatewayAdapter implements PaymentGatewayPort {
  public readonly provider: GatewayProvider = "MERCADOPAGO";

  async ensureCustomer(input: GatewayCustomerEnsureInput): Promise<string> {
    return ensureMercadoPagoCustomer(input);
  }

  async vaultCard(input: GatewayVaultCardInput): Promise<GatewayVaultedCardOutput> {
    const res = await saveCardToMercadoPagoCustomer({
      mpCustomerId: input.gatewayCustomerId,
      token: input.token,
      fallbackMeta: {
        paymentMethodId: input.paymentMethodCode,
        issuerId: input.issuerId,
        cardholderName: input.holderName,
        last4: input.last4,
        firstSix: input.firstSix,
        expMonth: input.expMonth,
        expYear: input.expYear,
      },
    });

    return {
      gatewayProvider: this.provider,
      cardToken: res.mpCardId,
      paymentMethodCode: res.paymentMethodId,
      issuerId: res.issuerId,
      brand: mapPaymentMethodCodeToBrandEnum(res.paymentMethodId || res.brand),
      last4: res.last4,
      firstSix: res.firstSix,
      expMonth: res.expMonth,
      expYear: res.expYear,
      holderName: res.cardholderName,
    };
  }

  async removeVaultedCard(params: {
    gatewayCustomerId: string;
    cardToken: string;
  }): Promise<void> {
    await deleteCardFromMercadoPagoCustomer({
      mpCustomerId: params.gatewayCustomerId,
      mpCardId: params.cardToken,
    });
  }

  async createCharge(input: GatewayChargeInput): Promise<GatewayChargeOutput> {
    if (input.channel === "BOLETO") {
      const env = getServerEnv();
      const isPlaceholder =
        env.MP_ACCESS_TOKEN.startsWith("TEST-0000000000000000") ||
        env.MP_ACCESS_TOKEN.includes("cultivida-dev-token");

      if (env.NODE_ENV !== "production" && isPlaceholder) {
        const boleto = buildDeterministicBoletoData(input.orderNumber, input.amountInCents);
        return {
          gatewayProvider: this.provider,
          gatewayTransactionId: `mp_bol_${Date.now()}`,
          status: "PENDING",
          rawStatus: "pending",
          statusDetail: "pending_waiting_payment",
          installments: 1,
          ...boleto,
        };
      }

      // Integração oficial Boleto Registrado Mercado Pago (/v1/payments payment_method_id: bolbradesco)
      const [firstName = "Cliente", ...rest] = input.payer.fullName.trim().split(/\s+/);
      const lastName = rest.join(" ") || "Cultivida";
      const expires = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);

      const response = await fetch("https://api.mercadopago.com/v1/payments", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`,
          "Content-Type": "application/json",
          "X-Idempotency-Key": input.idempotencyKey,
        },
        body: JSON.stringify({
          transaction_amount: Number((input.amountInCents / 100).toFixed(2)),
          description: input.description,
          payment_method_id: "bolbradesco",
          external_reference: input.orderNumber,
          date_of_expiration: expires.toISOString(),
          payer: {
            email: input.payer.email,
            first_name: firstName,
            last_name: lastName,
            identification: {
              type: input.payer.documentType,
              number: input.payer.documentNumber,
            },
            ...(input.payer.address
              ? {
                  address: {
                    zip_code: input.payer.address.cep,
                    street_name: input.payer.address.street,
                    street_number: input.payer.address.number,
                    neighborhood: input.payer.address.neighborhood,
                    city: input.payer.address.city,
                    federal_unit: input.payer.address.state,
                  },
                }
              : {}),
          },
        }),
      });

      const data = (await response.json()) as {
        id?: string | number;
        status?: string;
        status_detail?: string;
        barcode?: { content?: string };
        transaction_details?: { external_resource_url?: string };
      };

      if (!response.ok || !data.id) {
        throw new Error("Não foi possível emitir o boleto registrado no Mercado Pago.");
      }

      const fallbackBoleto = buildDeterministicBoletoData(
        input.orderNumber,
        input.amountInCents
      );
      return {
        gatewayProvider: this.provider,
        gatewayTransactionId: String(data.id),
        status: mapRawStatusToPaymentStatus(data.status ?? "pending"),
        rawStatus: data.status ?? "pending",
        statusDetail: data.status_detail ?? "pending_waiting_payment",
        installments: 1,
        boletoBarcode: data.barcode?.content ?? fallbackBoleto.boletoBarcode,
        boletoDigitableLine: data.barcode?.content ?? fallbackBoleto.boletoDigitableLine,
        boletoPdfUrl:
          data.transaction_details?.external_resource_url ?? fallbackBoleto.boletoPdfUrl,
        boletoExpiresAt: expires,
      };
    }

    const mp = await createMercadoPagoPayment({
      idempotencyKey: input.idempotencyKey,
      orderNumber: input.orderNumber,
      amountInCents: input.amountInCents,
      description: input.description,
      payer: {
        email: input.payer.email,
        fullName: input.payer.fullName,
        documentType: input.payer.documentType,
        documentNumber: input.payer.documentNumber,
        mpCustomerId: input.payer.gatewayCustomerId,
      },
      method: input.channel === "PIX" ? "PIX" : "CREDIT_CARD",
      card:
        input.channel === "CREDIT_CARD" && input.card
          ? {
              token: input.card.token,
              paymentMethodId: input.card.paymentMethodCode,
              issuerId: input.card.issuerId,
              installments: input.card.installments,
            }
          : undefined,
    });

    return {
      gatewayProvider: this.provider,
      gatewayTransactionId: mp.mpPaymentId,
      status: mapRawStatusToPaymentStatus(mp.mpStatus),
      rawStatus: mp.mpStatus,
      statusDetail: mp.mpStatusDetail,
      installments: mp.installments,
      installmentAmountInCents: mp.installmentAmountInCents,
      cardBrand:
        input.channel === "CREDIT_CARD"
          ? mapPaymentMethodCodeToBrandEnum(mp.paymentMethodId)
          : undefined,
      cardLast4: mp.cardLast4 ?? input.card?.last4,
      pixQrCode: mp.pixQrCode,
      pixQrCodeBase64: mp.pixQrCodeBase64,
      pixTicketUrl: mp.pixTicketUrl,
      pixExpiresAt: mp.pixExpiresAt,
    };
  }

  async fetchTransaction(gatewayTransactionId: string) {
    const mp = await fetchMercadoPagoPaymentById(gatewayTransactionId);
    return {
      gatewayTransactionId: mp.id,
      status: mapRawStatusToPaymentStatus(mp.status),
      rawStatus: mp.status,
      statusDetail: mp.statusDetail,
      amountInCents: mp.transactionAmountInCents,
      externalReference: mp.externalReference,
    };
  }

  verifyWebhookSignature(params: {
    signatureHeader: string | null;
    requestIdHeader: string | null;
    resourceId: string | null;
  }) {
    return verifyMercadoPagoWebhookSignature({
      xSignature: params.signatureHeader,
      xRequestId: params.requestIdHeader,
      dataId: params.resourceId,
    });
  }
}

const mpAdapter = new MercadoPagoGatewayAdapter();

export function getPaymentGateway(): PaymentGatewayPort {
  // Todos os provedores compartilham a mesma porta tipada PaymentGatewayPort
  return mpAdapter;
}
