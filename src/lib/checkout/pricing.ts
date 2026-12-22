export type ShippingRegionTier = "SUL" | "SUDESTE_CO" | "NORTE_NORDESTE" | "DEFAULT";

export interface AuthoritativeVariantItem {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string;
  imageUrl: string;
  unitPriceInCents: number;
  stockQuantity: number;
  weightGrams: number;
  requestedQuantity: number;
}

export interface AuthoritativeCoupon {
  id: string;
  code: string;
  discountType: "PERCENTAGE" | "FIXED_CENTS";
  discountValue: number;
  minSubtotalInCents: number;
  maxDiscountInCents: number | null;
  isActive: boolean;
  expiresAt: Date | null;
  usageLimit: number | null;
  usedCount: number;
}

export interface InstallmentOption {
  installments: number;
  installmentAmountInCents: number;
  totalAmountInCents: number;
  interestFree: boolean;
  label: string;
}

export interface AuthoritativeOrderBreakdown {
  lines: Array<{
    variantId: string;
    productId: string;
    productName: string;
    variantLabel: string;
    sku: string;
    imageUrl: string;
    unitPriceInCents: number;
    quantity: number;
    lineTotalInCents: number;
  }>;
  paymentChannel: "PIX" | "CREDIT_CARD" | "BOLETO";
  subtotalInCents: number;
  discountInCents: number;
  couponDiscountInCents: number;
  pixDiscountInCents: number;
  pixSavingsPreviewInCents: number;
  appliedCouponCode: string | null;
  couponError: string | null;
  shippingInCents: number;
  shippingService: string;
  shippingRegionTier: ShippingRegionTier;
  estimatedDeliveryDays: number;
  freeShippingThresholdInCents: number;
  remainingForFreeShippingInCents: number;
  totalInCents: number;
  cardOrBoletoTotalInCents: number;
  pixTotalInCents: number;
  installmentOptions: InstallmentOption[];
}

export const FREE_SHIPPING_THRESHOLD_CENTS = 19_900; // Referência padrão nacional no Drawer (Sul a partir de R$ 149)
export const MAX_INTEREST_FREE_INSTALLMENTS = 3; // Regra comercial Cultivida: até 3x sem juros
export const PIX_DISCOUNT_PERCENT = 3; // 3% OFF no Pix (ex: R$ 45,90 -> R$ 44,52 | R$ 24,90 -> R$ 24,15)

export class CheckoutBusinessError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CheckoutBusinessError";
    this.code = code;
  }
}

/**
 * Regras transparentes de Frete Regional a partir da fábrica em Garibaldi/RS:
 * - Sul (RS/SC/PR — CEP 8 e 9): Grátis >= R$ 149,00 | Base R$ 14,90
 * - Sudeste & Centro-Oeste (CEP 0,1,2,3,7): Grátis >= R$ 199,00 | Base R$ 19,90
 * - Norte & Nordeste (CEP 4,5,6): Grátis >= R$ 249,00 | Base R$ 26,90
 */
export function calculateShippingByCep(params: {
  cep?: string | null;
  netSubtotalInCents: number;
  totalWeightGrams: number;
}): {
  shippingInCents: number;
  shippingService: string;
  estimatedDeliveryDays: number;
  regionTier: ShippingRegionTier;
  freeThresholdInCents: number;
} {
  const digits = (params.cep ?? "").replace(/\D+/g, "");
  const extraKgSurcharge =
    Math.max(0, Math.floor((params.totalWeightGrams - 1500) / 1000)) * 350;

  if (!/^\d{8}$/.test(digits)) {
    const threshold = 19_900;
    if (params.netSubtotalInCents >= threshold) {
      return {
        shippingInCents: 0,
        shippingService: "Frete Grátis Cultivida",
        estimatedDeliveryDays: 4,
        regionTier: "DEFAULT",
        freeThresholdInCents: threshold,
      };
    }
    return {
      shippingInCents: 1990 + extraKgSurcharge,
      shippingService: "Entrega Padrão Cultivida (Garibaldi/RS)",
      estimatedDeliveryDays: 5,
      regionTier: "DEFAULT",
      freeThresholdInCents: threshold,
    };
  }

  const first = Number(digits[0]);

  // Região Sul (RS = 9, PR/SC = 8)
  if (first === 8 || first === 9) {
    const threshold = 14_900;
    if (params.netSubtotalInCents >= threshold) {
      return {
        shippingInCents: 0,
        shippingService: "Frete Grátis Sul (Expedição Garibaldi/RS)",
        estimatedDeliveryDays: 2,
        regionTier: "SUL",
        freeThresholdInCents: threshold,
      };
    }
    return {
      shippingInCents: 1490 + extraKgSurcharge,
      shippingService: "Expresso Serra Gaúcha & Sul",
      estimatedDeliveryDays: 2,
      regionTier: "SUL",
      freeThresholdInCents: threshold,
    };
  }

  // Sudeste & Centro-Oeste (0, 1, 2, 3, 7)
  if (first === 0 || first === 1 || first === 2 || first === 3 || first === 7) {
    const threshold = 19_900;
    if (params.netSubtotalInCents >= threshold) {
      return {
        shippingInCents: 0,
        shippingService: "Frete Grátis Sudeste & Centro-Oeste",
        estimatedDeliveryDays: 4,
        regionTier: "SUDESTE_CO",
        freeThresholdInCents: threshold,
      };
    }
    return {
      shippingInCents: 1990 + extraKgSurcharge,
      shippingService: "Transportadora Cultivida Sudeste/CO",
      estimatedDeliveryDays: 4,
      regionTier: "SUDESTE_CO",
      freeThresholdInCents: threshold,
    };
  }

  // Norte & Nordeste (4, 5, 6)
  const threshold = 24_900;
  if (params.netSubtotalInCents >= threshold) {
    return {
      shippingInCents: 0,
      shippingService: "Frete Grátis Nacional Cultivida",
      estimatedDeliveryDays: 7,
      regionTier: "NORTE_NORDESTE",
      freeThresholdInCents: threshold,
    };
  }
  return {
    shippingInCents: 2690 + extraKgSurcharge,
    shippingService: "Logística Nacional Cultivida",
    estimatedDeliveryDays: 7,
    regionTier: "NORTE_NORDESTE",
    freeThresholdInCents: threshold,
  };
}

/**
 * Parcelamento comercial oficial Cultivida: em até 3x sem juros.
 */
export function buildInstallmentSchedule(totalInCents: number): InstallmentOption[] {
  const format = (c: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(c / 100);

  const options: InstallmentOption[] = [];
  const minInstallmentCents = 1500; // R$ 15,00

  for (let n = 1; n <= MAX_INTEREST_FREE_INSTALLMENTS; n++) {
    if (n > 1 && Math.floor(totalInCents / n) < minInstallmentCents) {
      break;
    }
    const perInstallment = Math.ceil(totalInCents / n);
    options.push({
      installments: n,
      installmentAmountInCents: perInstallment,
      totalAmountInCents: totalInCents,
      interestFree: true,
      label:
        n === 1
          ? `1x de ${format(totalInCents)} sem juros`
          : `${n}x de ${format(perInstallment)} sem juros`,
    });
  }

  return options;
}

export function computeAuthoritativeOrderBreakdown(params: {
  items: AuthoritativeVariantItem[];
  coupon?: AuthoritativeCoupon | null;
  requestedCouponCode?: string | null;
  cep?: string | null;
  paymentChannel?: "PIX" | "CREDIT_CARD" | "BOLETO";
  now?: Date;
}): AuthoritativeOrderBreakdown {
  if (params.items.length === 0) {
    throw new CheckoutBusinessError("EMPTY_CART", "Nenhum item válido no pedido.");
  }

  const paymentChannel = params.paymentChannel ?? "CREDIT_CARD";
  const now = params.now ?? new Date();
  let subtotalInCents = 0;
  let totalWeightGrams = 0;

  const lines = params.items.map((item) => {
    if (!Number.isInteger(item.requestedQuantity) || item.requestedQuantity < 1) {
      throw new CheckoutBusinessError(
        "INVALID_QUANTITY",
        `Quantidade inválida para ${item.productName}.`
      );
    }
    if (item.requestedQuantity > item.stockQuantity) {
      throw new CheckoutBusinessError(
        "OUT_OF_STOCK",
        `Estoque insuficiente para "${item.productName} (${item.variantLabel})". Disponível: ${item.stockQuantity}.`
      );
    }

    const lineTotalInCents = item.unitPriceInCents * item.requestedQuantity;
    subtotalInCents += lineTotalInCents;
    totalWeightGrams += item.weightGrams * item.requestedQuantity;

    return {
      variantId: item.variantId,
      productId: item.productId,
      productName: item.productName,
      variantLabel: item.variantLabel,
      sku: item.sku,
      imageUrl: item.imageUrl,
      unitPriceInCents: item.unitPriceInCents,
      quantity: item.requestedQuantity,
      lineTotalInCents,
    };
  });

  let couponDiscountInCents = 0;
  let appliedCouponCode: string | null = null;
  let couponError: string | null = null;

  const wantedCode = params.requestedCouponCode?.trim().toUpperCase() || null;
  if (wantedCode) {
    const c = params.coupon;
    if (!c || !c.isActive) {
      couponError = "Cupom inválido ou indisponível.";
    } else if (c.expiresAt && c.expiresAt.getTime() < now.getTime()) {
      couponError = "Este cupom está expirado.";
    } else if (c.usageLimit !== null && c.usedCount >= c.usageLimit) {
      couponError = "Limite de utilizações deste cupom esgotado.";
    } else if (subtotalInCents < c.minSubtotalInCents) {
      const minFormatted = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
      }).format(c.minSubtotalInCents / 100);
      couponError = `Pedido mínimo de ${minFormatted} para usar o cupom ${c.code}.`;
    } else {
      if (c.discountType === "PERCENTAGE") {
        couponDiscountInCents = Math.floor((subtotalInCents * c.discountValue) / 100);
      } else {
        couponDiscountInCents = c.discountValue;
      }

      if (c.maxDiscountInCents !== null) {
        couponDiscountInCents = Math.min(couponDiscountInCents, c.maxDiscountInCents);
      }
      couponDiscountInCents = Math.min(
        couponDiscountInCents,
        Math.max(0, subtotalInCents - 100)
      );
      appliedCouponCode = c.code;
    }
  }

  const netAfterCoupon = Math.max(100, subtotalInCents - couponDiscountInCents);
  const shipping = calculateShippingByCep({
    cep: params.cep,
    netSubtotalInCents: netAfterCoupon,
    totalWeightGrams,
  });

  // Desconto oficial Pix (-3% sobre o valor líquido dos produtos, ex: 4590 -> -138 -> 4452)
  const pixSavingsPreviewInCents = Math.max(
    0,
    netAfterCoupon - Math.round(netAfterCoupon * (1 - PIX_DISCOUNT_PERCENT / 100))
  );
  const pixDiscountInCents = paymentChannel === "PIX" ? pixSavingsPreviewInCents : 0;

  const cardOrBoletoTotalInCents = netAfterCoupon + shipping.shippingInCents;
  const pixTotalInCents =
    Math.max(100, netAfterCoupon - pixSavingsPreviewInCents) + shipping.shippingInCents;

  const totalInCents =
    paymentChannel === "PIX" ? pixTotalInCents : cardOrBoletoTotalInCents;

  const remainingForFreeShippingInCents = Math.max(
    0,
    shipping.freeThresholdInCents - netAfterCoupon
  );

  return {
    lines,
    paymentChannel,
    subtotalInCents,
    discountInCents: couponDiscountInCents + pixDiscountInCents,
    couponDiscountInCents,
    pixDiscountInCents,
    pixSavingsPreviewInCents,
    appliedCouponCode,
    couponError,
    shippingInCents: shipping.shippingInCents,
    shippingService: shipping.shippingService,
    shippingRegionTier: shipping.regionTier,
    estimatedDeliveryDays: shipping.estimatedDeliveryDays,
    freeShippingThresholdInCents: shipping.freeThresholdInCents,
    remainingForFreeShippingInCents,
    totalInCents,
    cardOrBoletoTotalInCents,
    pixTotalInCents,
    installmentOptions: buildInstallmentSchedule(cardOrBoletoTotalInCents),
  };
}
