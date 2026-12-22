import { type NextRequest } from "next/server";
import {
  CULTIVIDA_COUPONS,
  CULTIVIDA_PRODUCTS,
} from "@/lib/catalog/seed-data";
import {
  CheckoutBusinessError,
  computeAuthoritativeOrderBreakdown,
  type AuthoritativeCoupon,
  type AuthoritativeVariantItem,
} from "@/lib/checkout/pricing";
import { prisma } from "@/lib/db/prisma";
import { verifySameOriginRequest } from "@/lib/security/headers";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { resolveRequestId, secureJsonResponse } from "@/lib/security/session";
import { checkoutQuoteSchema } from "@/lib/validators/schemas";

async function loadQuoteCatalogData(
  items: Array<{ variantId: string; quantity: number }>,
  couponCode?: string
): Promise<{
  variants: AuthoritativeVariantItem[];
  coupon: AuthoritativeCoupon | null;
}> {
  const variantIds = items.map((i) => i.variantId);

  try {
    const dbVariants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, isActive: true },
      include: { product: true },
    });

    if (dbVariants.length > 0) {
      const byId = new Map(dbVariants.map((v) => [v.id, v]));
      const resolved: AuthoritativeVariantItem[] = items.map((reqItem) => {
        const found = byId.get(reqItem.variantId);
        if (!found || !found.product.isActive) {
          throw new CheckoutBusinessError(
            "VARIANT_NOT_FOUND",
            "Um dos produtos selecionados não está mais disponível."
          );
        }
        return {
          variantId: found.id,
          productId: found.productId,
          productName: found.product.name,
          variantLabel: found.label,
          sku: found.sku,
          imageUrl: found.product.mainImageUrl,
          unitPriceInCents: found.priceInCents,
          stockQuantity: found.stockQuantity,
          weightGrams: found.weightGrams,
          requestedQuantity: reqItem.quantity,
        };
      });

      const dbCoupon = couponCode
        ? await prisma.coupon.findUnique({ where: { code: couponCode } })
        : null;

      return {
        variants: resolved,
        coupon: dbCoupon
          ? {
              id: dbCoupon.id,
              code: dbCoupon.code,
              discountType: dbCoupon.discountType,
              discountValue: dbCoupon.discountValue,
              minSubtotalInCents: dbCoupon.minSubtotalInCents,
              maxDiscountInCents: dbCoupon.maxDiscountInCents,
              isActive: dbCoupon.isActive,
              expiresAt: dbCoupon.expiresAt,
              usageLimit: dbCoupon.usageLimit,
              usedCount: dbCoupon.usedCount,
            }
          : null,
      };
    }
  } catch (err) {
    if (err instanceof CheckoutBusinessError) {
      throw err;
    }
  }

  const seedVariantsMap = new Map<string, Omit<AuthoritativeVariantItem, "requestedQuantity">>();
  for (const p of CULTIVIDA_PRODUCTS) {
    for (const v of p.variants) {
      seedVariantsMap.set(v.id, {
        variantId: v.id,
        productId: p.id,
        productName: p.name,
        variantLabel: v.label,
        sku: v.sku,
        imageUrl: p.mainImageUrl,
        unitPriceInCents: v.priceInCents,
        stockQuantity: v.stockQuantity,
        weightGrams: v.weightGrams,
      });
    }
  }

  const resolvedFallback: AuthoritativeVariantItem[] = items.map((reqItem) => {
    const found = seedVariantsMap.get(reqItem.variantId);
    if (!found) {
      throw new CheckoutBusinessError("VARIANT_NOT_FOUND", "Apresentação de produto inválida.");
    }
    return { ...found, requestedQuantity: reqItem.quantity };
  });

  const seedCoupon = couponCode
    ? CULTIVIDA_COUPONS.find((c) => c.code === couponCode) ?? null
    : null;

  return {
    variants: resolvedFallback,
    coupon: seedCoupon
      ? {
          id: `seed_${seedCoupon.code}`,
          code: seedCoupon.code,
          discountType: seedCoupon.discountType,
          discountValue: seedCoupon.discountValue,
          minSubtotalInCents: seedCoupon.minSubtotalInCents,
          maxDiscountInCents: seedCoupon.maxDiscountInCents,
          isActive: true,
          expiresAt: null,
          usageLimit: null,
          usedCount: 0,
        }
      : null,
  };
}

export async function POST(request: NextRequest) {
  const requestId = resolveRequestId(request);
  if (!verifySameOriginRequest(request)) {
    return secureJsonResponse({ error: "Origem inválida (CSRF)." }, { status: 403, requestId });
  }

  const ip = extractClientIp(request.headers);
  const rl = checkRateLimit({ key: `checkout:quote:${ip}`, limit: 45, windowMs: 60_000 });
  if (!rl.allowed) {
    return secureJsonResponse(
      { error: "Muitas simulações em sequência. Aguarde." },
      { status: 429, requestId }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return secureJsonResponse({ error: "JSON inválido." }, { status: 400, requestId });
  }

  const parsed = checkoutQuoteSchema.safeParse(body);
  if (!parsed.success) {
    return secureJsonResponse(
      { error: "Itens do carrinho inválidos.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 422, requestId }
    );
  }

  const aggregatedMap = new Map<string, number>();
  for (const item of parsed.data.items) {
    aggregatedMap.set(item.variantId, (aggregatedMap.get(item.variantId) ?? 0) + item.quantity);
  }
  const normalizedItems = Array.from(aggregatedMap.entries()).map(([variantId, quantity]) => ({
    variantId,
    quantity,
  }));

  try {
    const couponCode = parsed.data.couponCode || undefined;
    const { variants, coupon } = await loadQuoteCatalogData(normalizedItems, couponCode);
    const quote = computeAuthoritativeOrderBreakdown({
      items: variants,
      coupon,
      requestedCouponCode: couponCode,
      cep: parsed.data.cep,
      paymentChannel: parsed.data.paymentChannel,
    });

    return secureJsonResponse({ quote }, { requestId });
  } catch (error) {
    if (error instanceof CheckoutBusinessError) {
      return secureJsonResponse({ error: error.message, code: error.code }, { status: 400, requestId });
    }
    return secureJsonResponse({ error: "Erro ao calcular resumo do pedido." }, { status: 500, requestId });
  }
}
