import { z } from "zod";
import {
  isAdultBirthDate,
  isValidCNPJ,
  parseAndValidateDocument,
  stripNonDigits,
} from "./cpf-cnpj";
import { evaluatePasswordStrength } from "./password";

const BRAZILIAN_UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO",
  "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export const strongPasswordSchema = z
  .string()
  .min(10, "A senha deve ter no mínimo 10 caracteres.")
  .max(128, "A senha não pode exceder 128 caracteres.")
  .refine((val) => evaluatePasswordStrength(val).isCompliant, {
    message:
      "A senha deve conter ao menos 10 caracteres, maiúscula, minúscula, número, símbolo e não usar sequências óbvias.",
  });

export const cpfOrCnpjSchema = z
  .string()
  .min(11, "Informe um CPF ou CNPJ válido.")
  .max(20)
  .transform((val) => stripNonDigits(val))
  .refine((digits) => parseAndValidateDocument(digits).valid, {
    message: "CPF ou CNPJ inválido (dígitos verificadores incorretos).",
  });

export const cnpjOnlySchema = z
  .string()
  .min(14, "Informe um CNPJ válido.")
  .max(22)
  .transform((val) => stripNonDigits(val))
  .refine((digits) => isValidCNPJ(digits), {
    message: "CNPJ inválido (dígitos verificadores incorretos).",
  });

export const phoneBRSchema = z
  .string()
  .transform((val) => stripNonDigits(val))
  .refine((digits) => /^[1-9]{2}9?\d{8}$/.test(digits), {
    message: "Informe um telefone válido com DDD (10 ou 11 dígitos).",
  });

export const cepSchema = z
  .string()
  .transform((val) => stripNonDigits(val))
  .refine((digits) => /^\d{8}$/.test(digits), {
    message: "O CEP deve conter exatamente 8 dígitos numéricos.",
  });

export const ufSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (uf): uf is (typeof BRAZILIAN_UFS)[number] =>
      (BRAZILIAN_UFS as readonly string[]).includes(uf),
    { message: "UF inválida." }
  );

export const addressInputSchema = z
  .object({
    label: z.string().trim().min(2, "Identifique o endereço (ex: Casa).").max(60).default("Principal"),
    recipientName: z.string().trim().min(3, "Informe o nome do destinatário.").max(160),
    cep: cepSchema,
    street: z.string().trim().min(3, "Informe o logradouro.").max(200),
    number: z.string().trim().min(1, "Informe o número (ou S/N).").max(30),
    complement: z.string().trim().max(120).optional().or(z.literal("")),
    neighborhood: z.string().trim().min(2, "Informe o bairro.").max(120),
    city: z.string().trim().min(2, "Informe a cidade.").max(120),
    state: ufSchema,
    ibgeCode: z.string().trim().max(10).optional().or(z.literal("")),
    reference: z.string().trim().max(200).optional().or(z.literal("")),
    isDefaultShipping: z.boolean().optional().default(true),
    isDefaultBilling: z.boolean().optional().default(true),
  })
  .strict();

export const registerAccountSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(5, "Informe seu nome completo.")
      .max(160)
      .refine((val) => val.split(/\s+/).length >= 2, {
        message: "Informe nome e sobrenome.",
      }),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(255),
    documentNumber: cpfOrCnpjSchema,
    phone: phoneBRSchema,
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data de nascimento inválida.")
      .refine((val) => isAdultBirthDate(val), {
        message: "É necessário ter pelo menos 18 anos para abrir uma conta.",
      }),
    password: strongPasswordSchema,
    address: addressInputSchema,
    acceptTerms: z.literal(true, {
      errorMap: () => ({
        message: "Você deve aceitar os Termos de Uso e Política de Privacidade (LGPD).",
      }),
    }),
    marketingOptIn: z.boolean().optional().default(false),
    isB2BResellerRequest: z.boolean().optional().default(false),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(255),
    password: z.string().min(1, "Informe sua senha.").max(128),
    totpCode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "O código 2FA deve ter 6 dígitos.")
      .optional(),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(5, "Informe seu nome completo.")
      .max(160)
      .refine((val) => val.split(/\s+/).length >= 2, {
        message: "Informe nome e sobrenome.",
      }),
    phone: phoneBRSchema,
    marketingOptIn: z.boolean(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordSchema,
  })
  .strict()
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: "A nova senha deve ser diferente da senha atual.",
    path: ["newPassword"],
  });

/**
 * Schema PCI-DSS para carteira de cartões (`PaymentMethod`).
 * Suporta todas as 8 bandeiras exigidas e rejeita qualquer campo extra via `.strict()`.
 */
export const saveTokenizedCardSchema = z
  .object({
    token: z
      .string()
      .trim()
      .min(12, "Token de pagamento inválido.")
      .max(128)
      .regex(/^[a-zA-Z0-9_-]+$/, "Formato de token inválido."),
    paymentMethodId: z
      .enum(["visa", "master", "elo", "amex", "diners", "hipercard", "aura", "discover"])
      .or(z.string().trim().min(2).max(32)),
    issuerId: z.string().trim().max(40).optional(),
    cardholderName: z.string().trim().min(3).max(120),
    last4: z.string().regex(/^\d{4}$/, "Últimos 4 dígitos inválidos."),
    firstSix: z.string().regex(/^\d{6}$/).optional(),
    expMonth: z.number().int().min(1).max(12),
    expYear: z.number().int().min(2025).max(2060),
    isDefault: z.boolean().optional().default(true),
  })
  .strict();

export const cartItemPayloadSchema = z
  .object({
    variantId: z.string().trim().min(3).max(80),
    quantity: z.number().int().min(1, "Quantidade mínima é 1.").max(25, "Máximo de 25 unidades por item."),
  })
  .strict();

export const checkoutQuoteSchema = z
  .object({
    items: z.array(cartItemPayloadSchema).min(1, "O carrinho está vazio.").max(30),
    cep: cepSchema.optional(),
    couponCode: z.string().trim().toUpperCase().max(40).optional().or(z.literal("")),
    paymentChannel: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]).optional().default("PIX"),
  })
  .strict();

export const checkoutCreateSchema = z
  .object({
    items: z.array(cartItemPayloadSchema).min(1, "O carrinho está vazio.").max(30),
    addressId: z.string().trim().min(3, "Selecione um endereço de entrega.").max(80),
    couponCode: z.string().trim().toUpperCase().max(40).optional().or(z.literal("")),
    paymentMethod: z.enum(["PIX", "CREDIT_CARD", "BOLETO"]),
    cardPayment: z
      .object({
        token: z
          .string()
          .trim()
          .min(12)
          .max(128)
          .regex(/^[a-zA-Z0-9_-]+$/),
        paymentMethodId: z.string().trim().min(2).max(32),
        issuerId: z.string().trim().max(40).optional(),
        installments: z.number().int().min(1).max(3),
        savedCardId: z.string().trim().max(80).optional(),
        saveCardToWallet: z.boolean().optional().default(false),
        cardholderName: z.string().trim().min(3).max(120).optional(),
        last4: z.string().regex(/^\d{4}$/).optional(),
        expMonth: z.number().int().min(1).max(12).optional(),
        expYear: z.number().int().min(2025).max(2060).optional(),
      })
      .strict()
      .optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.paymentMethod === "CREDIT_CARD" && !data.cardPayment) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cardPayment"],
        message: "Os dados tokenizados do cartão são obrigatórios para pagamento via cartão.",
      });
    }
  });

export const b2bInquirySchema = z
  .object({
    companyName: z.string().trim().min(3, "Informe a Razão Social.").max(180),
    tradeName: z.string().trim().max(180).optional().or(z.literal("")),
    cnpj: cnpjOnlySchema,
    stateRegistration: z.string().trim().max(30).optional().or(z.literal("")),
    contactName: z.string().trim().min(3, "Informe o responsável comercial.").max(160),
    email: z.string().trim().toLowerCase().email("Informe um e-mail comercial válido.").max(255),
    whatsapp: phoneBRSchema,
    city: z.string().trim().min(2, "Informe a cidade.").max(120),
    state: ufSchema,
    businessSegment: z.string().trim().min(3, "Informe o segmento da loja.").max(80),
    estimatedMonthlyJars: z.coerce.number().int().min(12, "Pedido mínimo B2B: 12 potes.").max(10000),
    message: z.string().trim().max(1200).optional().or(z.literal("")),
  })
  .strict();

export const contactMessageSchema = z
  .object({
    fullName: z.string().trim().min(3, "Informe seu nome.").max(160),
    email: z.string().trim().toLowerCase().email("Informe um e-mail válido.").max(255),
    phone: z.string().trim().max(25).optional().or(z.literal("")),
    subject: z.string().trim().min(3, "Informe o assunto.").max(140),
    message: z.string().trim().min(10, "Escreva sua mensagem (mín. 10 caracteres).").max(2500),
  })
  .strict();

export const orderAddressChangeSchema = z
  .object({
    recipientName: z.string().trim().min(3).max(160),
    cep: cepSchema,
    street: z.string().trim().min(3).max(200),
    number: z.string().trim().min(1).max(30),
    complement: z.string().trim().max(120).optional().or(z.literal("")),
    neighborhood: z.string().trim().min(2).max(120),
    city: z.string().trim().min(2).max(120),
    state: ufSchema,
    deliveryNotes: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .strict();

export const supportTicketSchema = z
  .object({
    type: z.enum(["EXCHANGE", "DAMAGE", "DELIVERY_ISSUE", "GENERAL"]),
    subject: z.string().trim().min(4).max(160),
    description: z.string().trim().min(10).max(2000),
  })
  .strict();

export const operatorFulfillmentActionSchema = z
  .object({
    action: z.enum([
      "APPROVE_PROOF",
      "REJECT_PROOF",
      "APPROVE_ADDRESS_CHANGE",
      "REJECT_ADDRESS_CHANGE",
      "START_PREPARING",
      "MARK_SHIPPED",
    ]),
    proofId: z.string().trim().max(80).optional(),
    addressRequestId: z.string().trim().max(80).optional(),
    carrierName: z.string().trim().max(100).optional(),
    trackingCode: z.string().trim().max(80).optional(),
    trackingUrl: z.string().trim().url().max(512).optional().or(z.literal("")),
    invoiceNumber: z.string().trim().max(60).optional(),
    invoiceKey: z.string().trim().max(44).optional(),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const b2bDocumentReviewSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    rejectionReason: z.string().trim().max(300).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.decision === "REJECTED" && (!val.rejectionReason || val.rejectionReason.length < 4)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "Informe o motivo da recusa do documento B2B.",
      });
    }
  });
