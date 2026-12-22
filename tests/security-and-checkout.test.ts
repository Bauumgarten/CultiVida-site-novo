import crypto from "node:crypto";
import { describe, expect, it, beforeEach } from "vitest";
import {
  isAdultBirthDate,
  isValidCNPJ,
  isValidCPF,
  maskDocumentForDisplay,
  parseAndValidateDocument,
} from "@/lib/validators/cpf-cnpj";
import {
  detectCardBrand,
  isValidCardExpiry,
  isValidLuhn,
} from "@/lib/validators/luhn";
import { evaluatePasswordStrength } from "@/lib/validators/password";
import {
  checkoutCreateSchema,
  saveTokenizedCardSchema,
} from "@/lib/validators/schemas";
import {
  hashPasswordArgon2id,
  verifyPasswordArgon2id,
} from "@/lib/security/hash";
import { signAccessToken, verifyAccessToken } from "@/lib/security/jwt";
import {
  computeTotpAtCounter,
  decryptTotpSecret,
  encryptTotpSecret,
  generateTotpSetup,
  verifyTotpCode,
} from "@/lib/security/totp";
import {
  assertNoRawCardData,
  PciSecurityViolationError,
} from "@/lib/security/pci-guard";
import {
  checkRateLimit,
  resetRateLimiterForTests,
} from "@/lib/security/rate-limit";
import { getSecurityHeaders } from "@/lib/security/headers";
import { sanitizeAuditMetadata } from "@/lib/security/audit";
import {
  CheckoutBusinessError,
  computeAuthoritativeOrderBreakdown,
} from "@/lib/checkout/pricing";
import { verifyMercadoPagoWebhookSignature } from "@/lib/mercadopago/client";

describe("1. Validação Real de CPF, CNPJ, Idade e Mascaramento LGPD", () => {
  it("valida dígitos verificadores Módulo 11 de CPF e rejeita sequências repetidas", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true);
    expect(isValidCPF("529.982.247-24")).toBe(false);
    expect(isValidCPF("111.111.111-11")).toBe(false);
    expect(isValidCPF("00000000000")).toBe(false);
  });

  it("valida dígitos verificadores Módulo 11 de CNPJ", () => {
    expect(isValidCNPJ("11.222.333/0001-81")).toBe(true);
    expect(isValidCNPJ("11.222.333/0001-82")).toBe(false);
    expect(isValidCNPJ("22.222.222/2222-22")).toBe(false);
  });

  it("identifica tipo de documento e aplica máscara LGPD sem expor dígitos completos", () => {
    const parsed = parseAndValidateDocument("529.982.247-25");
    expect(parsed).toEqual({ valid: true, type: "CPF", digits: "52998224725" });
    expect(maskDocumentForDisplay("52998224725")).toBe("***.982.247-**");
  });

  it("impõe maioridade civil (>= 18 anos) para abertura de conta", () => {
    const refDate = new Date("2026-12-14T12:00:00Z");
    expect(isAdultBirthDate("2000-05-10", refDate)).toBe(true);
    expect(isAdultBirthDate("2012-08-20", refDate)).toBe(false);
  });
});

describe("2. Validação UI de Cartão (Luhn, Bandeiras Nacionais/Internacionais e Validade)", () => {
  it("detecta Visa, Mastercard, Elo, Amex e Hipercard e valida Algoritmo de Luhn", () => {
    expect(detectCardBrand("4111111111111111").id).toBe("visa");
    expect(detectCardBrand("5555555555554444").id).toBe("master");
    expect(detectCardBrand("378282246310005").id).toBe("amex");
    expect(detectCardBrand("5067070000000000").id).toBe("elo");
    expect(detectCardBrand("6062820000000000").id).toBe("hipercard");

    expect(isValidLuhn("4111 1111 1111 1111")).toBe(true);
    expect(isValidLuhn("4111 1111 1111 1112")).toBe(false);
  });

  it("rejeita cartões vencidos e aceita validades futuras", () => {
    const refNow = new Date("2026-12-14T12:00:00Z");
    expect(isValidCardExpiry(11, 2026, refNow)).toBe(false);
    expect(isValidCardExpiry(12, 2026, refNow)).toBe(true);
    expect(isValidCardExpiry(8, 2030, refNow)).toBe(true);
  });
});

describe("3. Senhas Fortes, Argon2id, JWT e 2FA TOTP Cifrado (AES-256-GCM)", () => {
  it("rejeita senhas fracas e aprova senhas fortes em conformidade com OWASP", () => {
    expect(evaluatePasswordStrength("curta1!A").isCompliant).toBe(false);
    expect(evaluatePasswordStrength("Senha123456!").isCompliant).toBe(false);
    const strong = evaluatePasswordStrength("CultiV!da#2026Org");
    expect(strong.isCompliant).toBe(true);
    expect(strong.score).toBeGreaterThanOrEqual(4);
  });

  it("gera hash Argon2id real e verifica credencial corretamente", async () => {
    const hash = await hashPasswordArgon2id("CultiV!da#2026Org");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPasswordArgon2id(hash, "CultiV!da#2026Org")).toBe(true);
    expect(await verifyPasswordArgon2id(hash, "SenhaIncorreta#99")).toBe(false);
  });

  it("assina e valida Access Token JWT rejeitando adulterações", async () => {
    const token = await signAccessToken({
      userId: "usr_cultivida_01",
      email: "cliente@cultividabr.com.br",
      name: "Helena Ribeiro",
      role: "CUSTOMER",
      totpEnabled: true,
    });
    const claims = await verifyAccessToken(token);
    expect(claims?.sub).toBe("usr_cultivida_01");
    expect(claims?.email).toBe("cliente@cultividabr.com.br");

    const tampered = `${token.slice(0, -4)}XXXX`;
    expect(await verifyAccessToken(tampered)).toBeNull();
  });

  it("cifra segredo TOTP com AES-256-GCM e valida código de 6 dígitos RFC 6238", () => {
    const setup = generateTotpSetup("cliente@cultividabr.com.br");
    const encrypted = encryptTotpSecret(setup.secretBase32);
    expect(encrypted).not.toContain(setup.secretBase32);

    const decrypted = decryptTotpSecret(encrypted);
    expect(decrypted).toBe(setup.secretBase32);

    const fixedNowMs = 1_765_000_000_000;
    const counter = Math.floor(fixedNowMs / 1000 / 30);
    const validCode = computeTotpAtCounter(decrypted, counter);
    expect(verifyTotpCode(decrypted, validCode, fixedNowMs)).toBe(true);
    expect(verifyTotpCode(decrypted, "000000", fixedNowMs)).toBe(false);
  });
});

describe("4. Conformidade PCI-DSS Zero-PAN, Headers HTTP, Rate Limit e Sanitização de AuditLog", () => {
  beforeEach(() => {
    resetRateLimiterForTests();
  });

  it("bloqueia qualquer tentativa de envio de PAN ou CVV para o servidor", () => {
    expect(() =>
      assertNoRawCardData({
        token: "mp_tok_98af71bc23de9012",
        cvv: "123",
      }),
    ).toThrow(PciSecurityViolationError);

    expect(() =>
      assertNoRawCardData({
        notes: "Meu cartão é 4111 1111 1111 1111",
      }),
    ).toThrow(PciSecurityViolationError);

    expect(() =>
      assertNoRawCardData({
        token: "mp_tok_98af71bc23de9012",
        paymentMethodId: "visa",
        last4: "1111",
        expMonth: 10,
        expYear: 2030,
      }),
    ).not.toThrow();
  });

  it("rejeita campos extras não autorizados nos schemas .strict() de cartão e checkout", () => {
    const attemptWithExtraCvv = saveTokenizedCardSchema.safeParse({
      token: "mp_tok_98af71bc23de9012",
      paymentMethodId: "visa",
      cardholderName: "HELENA RIBEIRO",
      last4: "4242",
      expMonth: 10,
      expYear: 2030,
      securityCode: "999",
    });
    expect(attemptWithExtraCvv.success).toBe(false);

    const missingCardPayload = checkoutCreateSchema.safeParse({
      items: [{ variantId: "var_clorofila_60ml", quantity: 1 }],
      addressId: "addr_01",
      paymentMethod: "CREDIT_CARD",
    });
    expect(missingCardPayload.success).toBe(false);
  });

  it("aplica rate limiting sliding-window, CSP Mercado Pago/ViaCEP e redação no AuditLog", () => {
    for (let i = 0; i < 3; i++) {
      expect(
        checkRateLimit({
          key: "ip:test",
          limit: 3,
          windowMs: 60_000,
          nowMs: 1000 + i,
        }).allowed,
      ).toBe(true);
    }
    const fourth = checkRateLimit({
      key: "ip:test",
      limit: 3,
      windowMs: 60_000,
      nowMs: 1005,
    });
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterSeconds).toBeGreaterThan(0);

    const headers = getSecurityHeaders();
    expect(headers["X-Frame-Options"]).toBe("DENY");
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Content-Security-Policy"]).toContain(
      "https://sdk.mercadopago.com",
    );
    expect(headers["Content-Security-Policy"]).toContain(
      "https://viacep.com.br",
    );

    const sanitized = sanitizeAuditMetadata({
      orderNumber: "CV-20261214-ABC",
      password: "secret",
      token: "mp_tok_secret",
      cvv: "123",
    });
    expect(sanitized).toEqual({
      orderNumber: "CV-20261214-ABC",
      password: "[REDACTED]",
      token: "[REDACTED]",
      cvv: "[REDACTED]",
    });
  });
});

describe("5. Motor Server-Authoritative de Checkout e Assinatura HMAC-SHA256 do Webhook MP", () => {
  const sampleItems = [
    {
      variantId: "var_caju_cacau_300g",
      productId: "prod_caju_cacau",
      productName: "Creme de Castanha de Caju & Cacau",
      variantLabel: "Pote 300g",
      sku: "CV-CAJU-CACAU-300",
      imageUrl: "/assets/cultivida/caju-cacau.png",
      unitPriceInCents: 4_590, // R$ 45,90
      stockQuantity: 10,
      weightGrams: 300,
      requestedQuantity: 4, // 4 * 4590 = 18360 (R$ 183,60)
    },
  ];

  it("calcula subtotal, cupom percentual, frete Sudeste/CO (< R$ 199,00), Pix (-3%) e até 3x sem juros", () => {
    const breakdown = computeAuthoritativeOrderBreakdown({
      items: sampleItems,
      requestedCouponCode: "CULTIVIDA10",
      coupon: {
        id: "cp_1",
        code: "CULTIVIDA10",
        discountType: "PERCENTAGE",
        discountValue: 10,
        minSubtotalInCents: 8_000,
        maxDiscountInCents: 5_000,
        isActive: true,
        expiresAt: null,
        usageLimit: null,
        usedCount: 0,
      },
      cep: "01310100", // SP — SUDESTE_CO (grátis >= R$ 199,00 | base R$ 19,90)
      paymentChannel: "CREDIT_CARD",
    });

    expect(breakdown.subtotalInCents).toBe(18_360);
    expect(breakdown.couponDiscountInCents).toBe(1_836);
    expect(breakdown.discountInCents).toBe(1_836);

    // Subtotal líquido = 16524 (< 19900), logo cobra frete Sudeste/CO (1990)
    expect(breakdown.shippingRegionTier).toBe("SUDESTE_CO");
    expect(breakdown.shippingInCents).toBe(1_990);
    expect(breakdown.cardOrBoletoTotalInCents).toBe(16_524 + 1_990);
    expect(breakdown.totalInCents).toBe(16_524 + 1_990);

    // Regra comercial oficial Cultivida: até 3x sem juros
    expect(breakdown.installmentOptions.length).toBe(3);
    expect(breakdown.installmentOptions.every((opt) => opt.interestFree)).toBe(
      true,
    );
  });

  it("aplica desconto de 3% no Pix sobre o líquido dos produtos sem descontar o frete", () => {
    const breakdown = computeAuthoritativeOrderBreakdown({
      items: [{ ...sampleItems[0]!, requestedQuantity: 1 }], // R$ 45,90
      cep: "01310100", // SP — frete 1990
      paymentChannel: "PIX",
    });

    // 4590 * 0.97 = 4452,3 -> 4452 (economia de 138 centavos)
    expect(breakdown.subtotalInCents).toBe(4_590);
    expect(breakdown.pixSavingsPreviewInCents).toBe(138);
    expect(breakdown.pixDiscountInCents).toBe(138);
    expect(breakdown.shippingInCents).toBe(1_990);
    expect(breakdown.pixTotalInCents).toBe(4_452 + 1_990);
    expect(breakdown.totalInCents).toBe(4_452 + 1_990);
  });

  it("concede frete grátis por região (Sul >= R$ 149, Sudeste/CO >= R$ 199, N/NE >= R$ 249) e bloqueia falta de estoque", () => {
    // Sul (Garibaldi/RS - CEP 9): 4 * 4590 = 18360 >= 14900 -> grátis
    const freeSul = computeAuthoritativeOrderBreakdown({
      items: sampleItems,
      cep: "95720000",
    });
    expect(freeSul.shippingRegionTier).toBe("SUL");
    expect(freeSul.shippingInCents).toBe(0);
    expect(freeSul.totalInCents).toBe(18_360);

    // Sudeste/CO (SP - CEP 0): 5 * 4590 = 22950 >= 19900 -> grátis
    const freeSudeste = computeAuthoritativeOrderBreakdown({
      items: [{ ...sampleItems[0]!, requestedQuantity: 5 }],
      cep: "01310100",
    });
    expect(freeSudeste.shippingRegionTier).toBe("SUDESTE_CO");
    expect(freeSudeste.shippingInCents).toBe(0);
    expect(freeSudeste.totalInCents).toBe(22_950);

    // Norte/Nordeste (PE - CEP 5): 6 * 4590 = 27540 >= 24900 -> grátis
    const freeNorth = computeAuthoritativeOrderBreakdown({
      items: [{ ...sampleItems[0]!, requestedQuantity: 6 }],
      cep: "50010000",
    });
    expect(freeNorth.shippingRegionTier).toBe("NORTE_NORDESTE");
    expect(freeNorth.shippingInCents).toBe(0);
    expect(freeNorth.totalInCents).toBe(27_540);

    // Estoque insuficiente
    expect(() =>
      computeAuthoritativeOrderBreakdown({
        items: [{ ...sampleItems[0]!, requestedQuantity: 99 }],
      }),
    ).toThrow(CheckoutBusinessError);
  });

  it("valida assinatura oficial x-signature HMAC-SHA256 do Mercado Pago e bloqueia replay/forja", () => {
    const secret = "mp_webhook_secret_cultivida_production_test";
    const dataId = "99887766AB";
    const requestId = "req-mp-12345-uuid";
    const ts = 1_765_000_100;

    // Manifesto oficial Mercado Pago com ID alfanumérico normalizado em minúsculas
    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const validHmac = crypto
      .createHmac("sha256", secret)
      .update(manifest, "utf8")
      .digest("hex");

    const okResult = verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${validHmac}`,
      xRequestId: requestId,
      dataId,
      secret,
      nowSeconds: ts + 15,
    });
    expect(okResult.valid).toBe(true);

    // Assinatura adulterada
    const forged = verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${"a".repeat(64)}`,
      xRequestId: requestId,
      dataId,
      secret,
      nowSeconds: ts + 15,
    });
    expect(forged.valid).toBe(false);

    // Replay attack fora da janela de 300s
    const replay = verifyMercadoPagoWebhookSignature({
      xSignature: `ts=${ts},v1=${validHmac}`,
      xRequestId: requestId,
      dataId,
      secret,
      nowSeconds: ts + 600,
    });
    expect(replay.valid).toBe(false);
  });
});
