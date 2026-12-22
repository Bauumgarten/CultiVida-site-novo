import fs from "node:fs";
import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { cacheGetJson, cacheSetJson } from "@/server/infra/redis";
import {
  CULTIVIDA_BLOG_POSTS,
  CULTIVIDA_CATEGORIES,
  CULTIVIDA_GOALS,
  CULTIVIDA_PRODUCTS,
  calculatePixPriceCents,
  type BlogPostDTO,
  type CatalogCategoryDTO,
  type CatalogProductDTO,
  type FloatingElementSpec,
  type GoalCollectionDTO,
  type RoutineSpecItem,
} from "@/lib/catalog/seed-data";

export interface StorefrontCatalogPayload {
  categories: CatalogCategoryDTO[];
  goals: GoalCollectionDTO[];
  products: CatalogProductDTO[];
  source: "database" | "canonical-seed";
}

function resolveExistingCutoutAsset(candidatePath: string | null | undefined): string | null {
  if (!candidatePath) return null;
  const normalized = candidatePath.replace(/^\/+/, "");
  const publicCandidate = path.resolve(process.cwd(), "public", normalized);
  if (fs.existsSync(publicCandidate)) {
    return `/${normalized}`;
  }
  return null;
}

function resolveVisualMetaBySlug(slug: string) {
  const match = CULTIVIDA_PRODUCTS.find((p) => p.slug === slug);
  return {
    packagingStyle: match?.packagingStyle ?? ("amber-jar" as const),
    botanicalTag: match?.botanicalTag ?? "Moinho de Pedra",
    labelTopLine: match?.labelTopLine ?? "culti",
    labelBottomLine: match?.labelBottomLine ?? "vida",
    watermarkWord: match?.watermarkWord ?? "CULTIVIDA",
    creamFillHex: match?.creamFillHex ?? "#C58940",
    isLightSurface: match?.isLightSurface ?? false,
    cutoutAssetPath: resolveExistingCutoutAsset(match?.cutoutAssetPath),
  };
}

export async function getStorefrontCatalog(): Promise<StorefrontCatalogPayload> {
  const cached = await cacheGetJson<StorefrontCatalogPayload>("catalog:storefront:v2");
  if (cached && cached.products.length > 0) {
    return cached;
  }

  try {
    const [dbCategories, dbGoals, dbProducts] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.goalCollection.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: {
          productLinks: {
            orderBy: { sortOrder: "asc" },
            include: { product: { select: { slug: true } } },
          },
        },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        include: {
          category: true,
          goalLinks: { include: { goalCollection: { select: { slug: true } } } },
          variants: {
            where: { isActive: true },
            orderBy: { sortOrder: "asc" },
          },
        },
        orderBy: [{ isHeroFeatured: "desc" }, { heroOrder: "asc" }, { createdAt: "asc" }],
      }),
    ]);

    if (dbProducts.length === 0) {
      return {
        categories: CULTIVIDA_CATEGORIES,
        goals: CULTIVIDA_GOALS,
        products: CULTIVIDA_PRODUCTS.map((p) => ({
          ...p,
          cutoutAssetPath: resolveExistingCutoutAsset(p.cutoutAssetPath),
        })),
        source: "canonical-seed",
      };
    }

    const categories: CatalogCategoryDTO[] = dbCategories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      description: c.description ?? "",
      flavorTheme: c.flavorTheme,
      accentHex: c.accentHex,
      badgeTextHex: c.badgeTextHex,
      sortOrder: c.sortOrder,
    }));

    const goals: GoalCollectionDTO[] = dbGoals.map((g) => ({
      id: g.id,
      slug: g.slug,
      title: g.title,
      subtitle: g.subtitle,
      flavorTheme: g.flavorTheme,
      accentHex: g.accentHex,
      coverImageUrl: g.coverImageUrl,
      featuredProductSlugs: g.productLinks.map((l) => l.product.slug),
      sortOrder: g.sortOrder,
    }));

    const products: CatalogProductDTO[] = dbProducts.map((p) => {
      const visual = resolveVisualMetaBySlug(p.slug);
      return {
        id: p.id,
        slug: p.slug,
        categorySlug: p.category.slug,
        categoryName: p.category.name,
        categoryAccentHex: p.category.accentHex,
        goalSlugs: p.goalLinks.map((gl) => gl.goalCollection.slug),
        name: p.name,
        labelTopLine: visual.labelTopLine,
        labelBottomLine: visual.labelBottomLine,
        watermarkWord: visual.watermarkWord,
        creamFillHex: visual.creamFillHex,
        subtitle: p.subtitle,
        shortDescription: p.shortDescription,
        description: p.description,
        ingredientsList: p.ingredientsList,
        allergenNotice: p.allergenNotice,
        flavorTheme: p.flavorTheme,
        primaryHex: p.surfaceHex,
        secondaryHex: p.secondaryHex,
        accentHex: p.accentHex,
        textOnSurfaceHex: p.textOnSurfaceHex,
        isLightSurface: visual.isLightSurface || p.surfaceHex.toUpperCase() === "#EFE6D5",
        packagingStyle: visual.packagingStyle,
        botanicalTag: visual.botanicalTag,
        cutoutAssetPath: resolveExistingCutoutAsset(p.cutoutAssetPath) ?? visual.cutoutAssetPath,
        mainImageUrl: p.mainImageUrl,
        floatingElements: Array.isArray(p.floatingElements)
          ? (p.floatingElements as unknown as FloatingElementSpec[])
          : [],
        routineSpecs: Array.isArray(p.nutritionalSpecs)
          ? (p.nutritionalSpecs as unknown as RoutineSpecItem[])
          : [],
        highlights: p.highlights,
        isHeroFeatured: p.isHeroFeatured,
        heroOrder: p.heroOrder,
        isEditorialHighlight: p.isEditorialHighlight,
        isRoutineSpotlight: p.isNutritionSpotlight,
        isHouseFavorite: p.isHouseFavorite,
        isHouseTrio: p.isHouseTrio,
        variants: p.variants.map((v) => ({
          id: v.id,
          sku: v.sku,
          label: v.label,
          priceInCents: v.priceInCents,
          pixPriceInCents: v.pixPriceInCents || calculatePixPriceCents(v.priceInCents),
          compareAtInCents: v.compareAtInCents,
          stockQuantity: v.stockQuantity,
          weightGrams: v.weightGrams,
          isDefault: v.isDefault,
        })),
      };
    });

    const payload: StorefrontCatalogPayload = {
      categories,
      goals,
      products,
      source: "database",
    };

    await cacheSetJson("catalog:storefront:v2", payload, 45);
    return payload;
  } catch {
    return {
      categories: CULTIVIDA_CATEGORIES,
      goals: CULTIVIDA_GOALS,
      products: CULTIVIDA_PRODUCTS.map((p) => ({
        ...p,
        cutoutAssetPath: resolveExistingCutoutAsset(p.cutoutAssetPath),
      })),
      source: "canonical-seed",
    };
  }
}

export async function getPublishedBlogPosts(): Promise<BlogPostDTO[]> {
  try {
    const posts = await prisma.blogPost.findMany({
      where: { isPublished: true },
      orderBy: { publishedAt: "desc" },
    });
    if (posts.length === 0) return CULTIVIDA_BLOG_POSTS;
    return posts.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      content: p.content,
      category: p.category,
      authorName: p.authorName,
      coverImageUrl: p.coverImageUrl,
      readingMinutes: p.readingMinutes,
      tags: p.tags,
      publishedAt: p.publishedAt.toISOString(),
    }));
  } catch {
    return CULTIVIDA_BLOG_POSTS;
  }
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(cents / 100);
}
