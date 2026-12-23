import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, it, beforeEach } from "vitest";
import {
  isAdultBirthDate,
  isValidCNPJ,
  isValidCPF,
  maskDocumentForDisplay,
  parseAndValidateDocument,
} from "@/lib/validators/cpf-cnpj";
import {
  ALL_DISPLAY_CARD_BRANDS,
  detectCardBrand,
  isValidCardExpiry,
  isValidLuhn,
  mapPaymentMethodCodeToBrandEnum,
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
import {
  assertOrderStateTransition,
  canModifyAddressBeforeShipment,
  OrderStateViolationError,
} from "@/server/services/order-state-machine";
import {
  inspectAndValidateUploadBuffer,
  MAX_UPLOAD_SIZE_BYTES,
  UploadSecurityError,
} from "@/server/storage/magic-bytes";
import {
  createShortLivedPresignedUrl,
  PRESIGNED_URL_TTL_SECONDS,
  readPrivateObjectBuffer,
  storeValidatedPrivateObject,
  verifyShortLivedPresignedUrl,
} from "@/server/storage/private-storage";
import {
  CULTIVIDA_BRAND,
  CULTIVIDA_PRODUCTS,
} from "@/lib/catalog/seed-data";

describe("1. Validação Real de CPF, CNPJ (incluindo Cultivida Garibaldi/RS), Idade e Mascaramento LGPD", () => {
  it("valida dígitos verificadores Módulo 11 de CPF e rejeita sequências repetidas", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true);
    expect(isValidCPF("529.982.247-24")).toBe(false);
    expect(isValidCPF("111.111.111-11")).toBe(false);
    expect(isValidCPF("00000000000")).toBe(false);
  });

  it("valida dígitos verificadores Módulo 11 de CNPJ incluindo o CNPJ oficial da Cultivida", () => {
    expect(isValidCNPJ(CULTIVIDA_BRAND.cnpj)).toBe(true);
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

describe("2. Validação UI de Cartão — Todas as 8 Bandeiras Exigidas, Luhn e Validade", () => {
  it("detecta todas as 8 bandeiras oficiais (Visa, Mastercard, Elo, Amex, Diners, Hipercard, Aura e Discover)", () => {
    expect(ALL_DISPLAY_CARD_BRANDS).toHaveLength(8);
    expect(detectCardBrand("4111111111111111").id).toBe("visa");
    expect(detectCardBrand("5555555555554444").id).toBe("master");
    expect(detectCardBrand("5067070000000000").id).toBe("elo");
    expect(detectCardBrand("378282246310005").id).toBe("amex");
    expect(detectCardBrand("30123456789012").id).toBe("diners");
    expect(detectCardBrand("6062820000000000").id).toBe("hipercard");
    expect(detectCardBrand("5078000000000000000").id).toBe("aura");
    expect(detectCardBrand("6011000990139424").id).toBe("discover");

    expect(mapPaymentMethodCodeToBrandEnum("diners")).toBe("DINERS");
    expect(mapPaymentMethodCodeToBrandEnum("aura")).toBe("AURA");
    expect(mapPaymentMethodCodeToBrandEnum("discover")).toBe("DISCOVER");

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

describe("3. Senhas Fortes, Argon2id, JWT RBAC (4 Papéis) e 2FA TOTP Cifrado (AES-256-GCM)", () => {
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

  it("assina e valida Access Token JWT preservando papel RBAC e rejeitando adulterações", async () => {
    const roles = ["CUSTOMER", "B2B_RESELLER", "OPERATOR", "ADMIN"] as const;
    for (const role of roles) {
      const token = await signAccessToken({
        userId: `usr_${role.toLowerCase()}`,
        email: `${role.toLowerCase()}@cultividabr.com.br`,
        name: "Usuário Cultivida",
        role,
        totpEnabled: true,
      });
      const claims = await verifyAccessToken(token);
      expect(claims?.role).toBe(role);

      const tampered = `${token.slice(0, -4)}XXXX`;
      expect(await verifyAccessToken(tampered)).toBeNull();
    }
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
      items: [{ variantId: "var_caju_cacau_190g", quantity: 1 }],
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

describe("5. Motor Server-Authoritative de Checkout (Pix -3%, 3x Sem Juros, Frete Regional) & Webhook HMAC", () => {
  const sampleItems = [
    {
      variantId: "var_caju_cacau_190g",
      productId: "prod_caju_cacau",
      productName: "Creme de Castanha de Caju & Cacau",
      variantLabel: "Pote 190g",
      sku: "CV-CAJU-CACAU-190",
      imageUrl: "/images/cultivida/lineup-cremes-board.jpg",
      unitPriceInCents: 4_590, // R$ 45,90
      stockQuantity: 10,
      weightGrams: 190,
      requestedQuantity: 4, // 4 * 4590 = 18360 (R$ 183,60)
    },
  ];

  it("valida os 5 produtos oficiais Cultivida com preços exatos e Pix -3%", () => {
    expect(CULTIVIDA_PRODUCTS).toHaveLength(5);

    const bySlug = new Map(CULTIVIDA_PRODUCTS.map((p) => [p.slug, p]));

    const amendoim = bySlug.get("creme-de-amendoim")!.variants.find((v) => v.isDefault)!;
    expect(amendoim.priceInCents).toBe(2_490);
    expect(amendoim.pixPriceInCents).toBe(2_415);

    const cocoCaju = bySlug.get("creme-coco-e-castanha-de-caju")!;
    const cocoCajuVar = cocoCaju.variants.find((v) => v.isDefault)!;
    expect(cocoCajuVar.priceInCents).toBe(4_590);
    expect(cocoCajuVar.pixPriceInCents).toBe(4_452);
    expect(cocoCaju.isLightSurface).toBe(true);

    const cajuCacau = bySlug.get("creme-castanha-de-caju-e-cacau")!.variants.find((v) => v.isDefault)!;
    expect(cajuCacau.priceInCents).toBe(4_590);
    expect(cajuCacau.pixPriceInCents).toBe(4_452);

    const cajuPuro = bySlug.get("creme-de-castanha-de-caju")!.variants.find((v) => v.isDefault)!;
    expect(cajuPuro.priceInCents).toBe(4_490);
    expect(cajuPuro.pixPriceInCents).toBe(4_355);

    const cajuUva = bySlug.get("creme-castanha-de-caju-e-uva")!.variants.find((v) => v.isDefault)!;
    expect(cajuUva.priceInCents).toBe(4_590);
    expect(cajuUva.pixPriceInCents).toBe(4_452);
  });

  it("calcula subtotal, cupom percentual, frete Sudeste/CO (< R$ 199,00) e até 3x sem juros", () => {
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
    expect(breakdown.shippingRegionTier).toBe("SUDESTE_CO");
    expect(breakdown.shippingInCents).toBe(1_990);
    expect(breakdown.cardOrBoletoTotalInCents).toBe(16_524 + 1_990);
    expect(breakdown.totalInCents).toBe(16_524 + 1_990);

    // Regra comercial oficial Cultivida: até 3x sem juros
    expect(breakdown.installmentOptions).toHaveLength(3);
    expect(breakdown.installmentOptions.every((opt) => opt.interestFree)).toBe(true);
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
    const freeSul = computeAuthoritativeOrderBreakdown({
      items: sampleItems,
      cep: "95720000", // Garibaldi/RS
    });
    expect(freeSul.shippingRegionTier).toBe("SUL");
    expect(freeSul.shippingInCents).toBe(0);
    expect(freeSul.totalInCents).toBe(18_360);

    const freeSudeste = computeAuthoritativeOrderBreakdown({
      items: [{ ...sampleItems[0]!, requestedQuantity: 5 }],
      cep: "01310100",
    });
    expect(freeSudeste.shippingRegionTier).toBe("SUDESTE_CO");
    expect(freeSudeste.shippingInCents).toBe(0);
    expect(freeSudeste.totalInCents).toBe(22_950);

    const freeNorth = computeAuthoritativeOrderBreakdown({
      items: [{ ...sampleItems[0]!, requestedQuantity: 6 }],
      cep: "50010000",
    });
    expect(freeNorth.shippingRegionTier).toBe("NORTE_NORDESTE");
    expect(freeNorth.shippingInCents).toBe(0);
    expect(freeNorth.totalInCents).toBe(27_540);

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

    const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
    const validHmac = crypto
      .createHmac("sha256", secret)
      .update(manifest, "utf8")
      .digest("hex");

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${validHmac}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowSeconds: ts + 15,
      }).valid,
    ).toBe(true);

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${"a".repeat(64)}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowSeconds: ts + 15,
      }).valid,
    ).toBe(false);

    expect(
      verifyMercadoPagoWebhookSignature({
        xSignature: `ts=${ts},v1=${validHmac}`,
        xRequestId: requestId,
        dataId,
        secret,
        nowSeconds: ts + 600,
      }).valid,
    ).toBe(false);
  });
});

describe("6. Máquina de Estados de Pedidos & Enforcement Estrito de RBAC", () => {
  it("impede terminantemente que CUSTOMER ou B2B_RESELLER marquem pedido como PAID, PREPARING_SHIPMENT ou SHIPPED", () => {
    for (const actor of ["CUSTOMER", "B2B_RESELLER"] as const) {
      expect(() =>
        assertOrderStateTransition({
          actor,
          fromStatus: "PENDING_PAYMENT",
          toStatus: "PAID",
          isOrderOwner: true,
        }),
      ).toThrow(OrderStateViolationError);

      expect(() =>
        assertOrderStateTransition({
          actor,
          fromStatus: "PAID",
          toStatus: "PREPARING_SHIPMENT",
          isOrderOwner: true,
        }),
      ).toThrow(OrderStateViolationError);

      expect(() =>
        assertOrderStateTransition({
          actor,
          fromStatus: "PAID",
          toStatus: "SHIPPED",
          isOrderOwner: true,
        }),
      ).toThrow(OrderStateViolationError);
    }
  });

  it("permite ao cliente titular enviar comprovante (PAYMENT_UNDER_REVIEW sem autoaprovar) e confirmar entrega (DELIVERED)", () => {
    expect(() =>
      assertOrderStateTransition({
        actor: "CUSTOMER",
        fromStatus: "PENDING_PAYMENT",
        toStatus: "PAYMENT_UNDER_REVIEW",
        isOrderOwner: true,
        viaProofSubmission: true,
      }),
    ).not.toThrow();

    expect(() =>
      assertOrderStateTransition({
        actor: "CUSTOMER",
        fromStatus: "SHIPPED",
        toStatus: "DELIVERED",
        isOrderOwner: true,
      }),
    ).not.toThrow();

    // Bloqueia se não for titular do pedido (IDOR protection)
    expect(() =>
      assertOrderStateTransition({
        actor: "CUSTOMER",
        fromStatus: "SHIPPED",
        toStatus: "DELIVERED",
        isOrderOwner: false,
      }),
    ).toThrow(OrderStateViolationError);
  });

  it("permite a OPERATOR/ADMIN despachar (PREPARING_SHIPMENT -> SHIPPED) e bloqueia alteração de endereço após SHIPPED", () => {
    expect(() =>
      assertOrderStateTransition({
        actor: "OPERATOR",
        fromStatus: "PAID",
        toStatus: "PREPARING_SHIPMENT",
        isOrderOwner: false,
      }),
    ).not.toThrow();

    expect(() =>
      assertOrderStateTransition({
        actor: "OPERATOR",
        fromStatus: "PREPARING_SHIPMENT",
        toStatus: "SHIPPED",
        isOrderOwner: false,
      }),
    ).not.toThrow();

    // OPERATOR não pode executar REFUNDED (exclusivo ADMIN/WEBHOOK_GATEWAY)
    expect(() =>
      assertOrderStateTransition({
        actor: "OPERATOR",
        fromStatus: "PAID",
        toStatus: "REFUNDED",
        isOrderOwner: false,
      }),
    ).toThrow(OrderStateViolationError);

    expect(canModifyAddressBeforeShipment("PAID")).toBe(true);
    expect(canModifyAddressBeforeShipment("PREPARING_SHIPMENT")).toBe(true);
    expect(canModifyAddressBeforeShipment("SHIPPED")).toBe(false);
    expect(canModifyAddressBeforeShipment("DELIVERED")).toBe(false);
  });
});

describe("7. Segurança de Uploads Privados (Magic Bytes, Anti-XXE, Zero public/ e URLs Pré-Assinadas de 120s)", () => {
  it("valida assinaturas binárias reais de PDF, PNG, JPEG e XML NFe", () => {
    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF", "latin1");
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    const validNfeXml = Buffer.from(
      '<?xml version="1.0" encoding="UTF-8"?><nfeProc><NFe><infNFe Id="NFe4326124542175100011055001"/></NFe></nfeProc>',
      "utf8",
    );

    expect(
      inspectAndValidateUploadBuffer({
        buffer: validPdf,
        allowedKinds: ["PDF", "PNG", "JPEG"],
      }).kind,
    ).toBe("PDF");

    expect(
      inspectAndValidateUploadBuffer({
        buffer: validPng,
        allowedKinds: ["PDF", "PNG", "JPEG"],
      }).kind,
    ).toBe("PNG");

    expect(
      inspectAndValidateUploadBuffer({
        buffer: validJpeg,
        allowedKinds: ["PDF", "PNG", "JPEG"],
      }).kind,
    ).toBe("JPEG");

    expect(
      inspectAndValidateUploadBuffer({
        buffer: validNfeXml,
        allowedKinds: ["PDF", "XML_NFE"],
      }).kind,
    ).toBe("XML_NFE");
  });

  it("bloqueia spoofing de extensão (.exe/.svg), PDF com JavaScript, XML com XXE (DOCTYPE/ENTITY) e arquivos > 5 MB", () => {
    const exeDisguisedAsJpg = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]); // MZ header
    expect(() =>
      inspectAndValidateUploadBuffer({
        buffer: exeDisguisedAsJpg,
        allowedKinds: ["JPEG", "PNG", "PDF"],
      }),
    ).toThrow(UploadSecurityError);

    const maliciousPdf = Buffer.from("%PDF-1.7\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>", "latin1");
    expect(() =>
      inspectAndValidateUploadBuffer({
        buffer: maliciousPdf,
        allowedKinds: ["PDF"],
      }),
    ).toThrow(UploadSecurityError);

    const xxeXml = Buffer.from(
      '<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><NFe>&xxe;</NFe>',
      "utf8",
    );
    expect(() =>
      inspectAndValidateUploadBuffer({
        buffer: xxeXml,
        allowedKinds: ["XML_NFE"],
      }),
    ).toThrow(UploadSecurityError);

    const oversizedPdf = Buffer.alloc(MAX_UPLOAD_SIZE_BYTES + 128, 0x20);
    Buffer.from("%PDF-1.7\n").copy(oversizedPdf, 0);
    expect(() =>
      inspectAndValidateUploadBuffer({
        buffer: oversizedPdf,
        allowedKinds: ["PDF"],
      }),
    ).toThrow(UploadSecurityError);
  });

  it("armazena objeto com UUIDv4 fora de public/ (.private-storage) e valida URL pré-assinada HMAC-SHA256 de 120s", async () => {
    const samplePdf = Buffer.from("%PDF-1.7\n%Comprovante Pix Cultivida\n%%EOF", "latin1");
    const stored = await storeValidatedPrivateObject({
      buffer: samplePdf,
      purpose: "PAYMENT_PROOF",
      allowedKinds: ["PDF", "PNG", "JPEG"],
    });

    expect(stored.objectKey).toMatch(
      /^private\/payment_proof\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.pdf$/,
    );
    expect(stored.objectKey.includes("public")).toBe(false);

    const readBack = await readPrivateObjectBuffer({
      objectKey: stored.objectKey,
      expectedSha256: stored.verified.sha256Hash,
    });
    expect(readBack.equals(samplePdf)).toBe(true);

    // Limpa arquivo temporário de teste do cofre privado
    const fullDiskPath = path.resolve(process.cwd(), ".private-storage", stored.objectKey);
    await fs.unlink(fullDiskPath);

    const nowSec = 1_765_500_000;
    const presigned = createShortLivedPresignedUrl({
      objectId: "obj_proof_01",
      viewerUserId: "usr_operator_01",
      nowSeconds: nowSec,
    });
    expect(presigned.ttlSeconds).toBe(PRESIGNED_URL_TTL_SECONDS);

    const parsedUrl = new URL(presigned.url, "http://localhost:3000");
    const exp = parsedUrl.searchParams.get("exp");
    const sig = parsedUrl.searchParams.get("sig");

    // Válida dentro da janela de 120s para o mesmo viewer
    expect(
      verifyShortLivedPresignedUrl({
        objectId: "obj_proof_01",
        viewerUserId: "usr_operator_01",
        exp,
        sig,
        nowSeconds: nowSec + 60,
      }),
    ).toBe(true);

    // Rejeitada se usada por outro usuário (mesmo autenticado)
    expect(
      verifyShortLivedPresignedUrl({
        objectId: "obj_proof_01",
        viewerUserId: "usr_attacker_99",
        exp,
        sig,
        nowSeconds: nowSec + 60,
      }),
    ).toBe(false);

    // Rejeitada após expirar os 120s
    expect(
      verifyShortLivedPresignedUrl({
        objectId: "obj_proof_01",
        viewerUserId: "usr_operator_01",
        exp,
        sig,
        nowSeconds: nowSec + 121,
      }),
    ).toBe(false);
  });
});
