import { Prisma, PrismaClient } from "@prisma/client";
import { hashPasswordArgon2id } from "../src/lib/security/hash";
import {
  CULTIVIDA_BLOG_POSTS,
  CULTIVIDA_CATEGORIES,
  CULTIVIDA_COUPONS,
  CULTIVIDA_GOALS,
  CULTIVIDA_PRODUCTS,
} from "../src/lib/catalog/seed-data";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Iniciando seed oficial Cultivida Produtos Naturais (Garibaldi/RS)...");

  const categoryIdBySlug = new Map<string, string>();
  for (const cat of CULTIVIDA_CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        flavorTheme: cat.flavorTheme,
        accentHex: cat.accentHex,
        badgeTextHex: cat.badgeTextHex,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
      create: {
        id: cat.id,
        slug: cat.slug,
        name: cat.name,
        description: cat.description,
        flavorTheme: cat.flavorTheme,
        accentHex: cat.accentHex,
        badgeTextHex: cat.badgeTextHex,
        sortOrder: cat.sortOrder,
        isActive: true,
      },
    });
    categoryIdBySlug.set(cat.slug, record.id);
  }

  const goalIdBySlug = new Map<string, string>();
  for (const goal of CULTIVIDA_GOALS) {
    const record = await prisma.goalCollection.upsert({
      where: { slug: goal.slug },
      update: {
        title: goal.title,
        subtitle: goal.subtitle,
        flavorTheme: goal.flavorTheme,
        accentHex: goal.accentHex,
        coverImageUrl: goal.coverImageUrl,
        sortOrder: goal.sortOrder,
        isActive: true,
      },
      create: {
        id: goal.id,
        slug: goal.slug,
        title: goal.title,
        subtitle: goal.subtitle,
        flavorTheme: goal.flavorTheme,
        accentHex: goal.accentHex,
        coverImageUrl: goal.coverImageUrl,
        sortOrder: goal.sortOrder,
        isActive: true,
      },
    });
    goalIdBySlug.set(goal.slug, record.id);
  }

  for (const prod of CULTIVIDA_PRODUCTS) {
    const categoryId = categoryIdBySlug.get(prod.categorySlug);
    if (!categoryId) {
      throw new Error(`Categoria não encontrada para slug: ${prod.categorySlug}`);
    }

    const floatingJson = prod.floatingElements as unknown as Prisma.InputJsonValue;
    const specsJson = prod.routineSpecs as unknown as Prisma.InputJsonValue;

    const productRecord = await prisma.product.upsert({
      where: { slug: prod.slug },
      update: {
        categoryId,
        name: prod.name,
        subtitle: prod.subtitle,
        shortDescription: prod.shortDescription,
        description: prod.description,
        ingredientsList: prod.ingredientsList,
        allergenNotice: prod.allergenNotice,
        flavorTheme: prod.flavorTheme,
        surfaceHex: prod.primaryHex,
        secondaryHex: prod.secondaryHex,
        accentHex: prod.accentHex,
        textOnSurfaceHex: prod.textOnSurfaceHex,
        cutoutAssetPath: prod.cutoutAssetPath,
        mainImageUrl: prod.mainImageUrl,
        floatingElements: floatingJson,
        nutritionalSpecs: specsJson,
        highlights: prod.highlights,
        isHeroFeatured: prod.isHeroFeatured,
        heroOrder: prod.heroOrder,
        isEditorialHighlight: prod.isEditorialHighlight,
        isNutritionSpotlight: prod.isRoutineSpotlight,
        isHouseFavorite: prod.isHouseFavorite,
        isHouseTrio: prod.isHouseTrio,
        isActive: true,
      },
      create: {
        id: prod.id,
        categoryId,
        slug: prod.slug,
        name: prod.name,
        subtitle: prod.subtitle,
        shortDescription: prod.shortDescription,
        description: prod.description,
        ingredientsList: prod.ingredientsList,
        allergenNotice: prod.allergenNotice,
        flavorTheme: prod.flavorTheme,
        surfaceHex: prod.primaryHex,
        secondaryHex: prod.secondaryHex,
        accentHex: prod.accentHex,
        textOnSurfaceHex: prod.textOnSurfaceHex,
        cutoutAssetPath: prod.cutoutAssetPath,
        mainImageUrl: prod.mainImageUrl,
        floatingElements: floatingJson,
        nutritionalSpecs: specsJson,
        highlights: prod.highlights,
        isHeroFeatured: prod.isHeroFeatured,
        heroOrder: prod.heroOrder,
        isEditorialHighlight: prod.isEditorialHighlight,
        isNutritionSpotlight: prod.isRoutineSpotlight,
        isHouseFavorite: prod.isHouseFavorite,
        isHouseTrio: prod.isHouseTrio,
        isActive: true,
      },
    });

    for (const [idx, variant] of prod.variants.entries()) {
      await prisma.productVariant.upsert({
        where: { sku: variant.sku },
        update: {
          productId: productRecord.id,
          label: variant.label,
          priceInCents: variant.priceInCents,
          pixPriceInCents: variant.pixPriceInCents,
          compareAtInCents: variant.compareAtInCents,
          stockQuantity: variant.stockQuantity,
          weightGrams: variant.weightGrams,
          isDefault: variant.isDefault,
          sortOrder: idx + 1,
          isActive: true,
        },
        create: {
          id: variant.id,
          productId: productRecord.id,
          sku: variant.sku,
          label: variant.label,
          priceInCents: variant.priceInCents,
          pixPriceInCents: variant.pixPriceInCents,
          compareAtInCents: variant.compareAtInCents,
          stockQuantity: variant.stockQuantity,
          weightGrams: variant.weightGrams,
          isDefault: variant.isDefault,
          sortOrder: idx + 1,
          isActive: true,
        },
      });
    }

    for (const [idx, goalSlug] of prod.goalSlugs.entries()) {
      const goalId = goalIdBySlug.get(goalSlug);
      if (goalId) {
        await prisma.productGoalLink.upsert({
          where: {
            productId_goalCollectionId: {
              productId: productRecord.id,
              goalCollectionId: goalId,
            },
          },
          update: { sortOrder: idx + 1 },
          create: {
            productId: productRecord.id,
            goalCollectionId: goalId,
            sortOrder: idx + 1,
          },
        });
      }
    }
  }

  for (const coupon of CULTIVIDA_COUPONS) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      update: {
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minSubtotalInCents: coupon.minSubtotalInCents,
        maxDiscountInCents: coupon.maxDiscountInCents,
        isActive: true,
      },
      create: {
        code: coupon.code,
        description: coupon.description,
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        minSubtotalInCents: coupon.minSubtotalInCents,
        maxDiscountInCents: coupon.maxDiscountInCents,
        isActive: true,
      },
    });
  }

  for (const post of CULTIVIDA_BLOG_POSTS) {
    await prisma.blogPost.upsert({
      where: { slug: post.slug },
      update: {
        title: post.title,
        excerpt: post.excerpt,
        content: post.content,
        category: post.category,
        authorName: post.authorName,
        coverImageUrl: post.coverImageUrl,
        readingMinutes: post.readingMinutes,
        tags: post.tags,
        isPublished: true,
      },
      create: {
        id: post.id,
        slug: post.slug,
        title: post.title,
        excerpt: post.excerpt,
        content: post.content,
        category: post.category,
        authorName: post.authorName,
        coverImageUrl: post.coverImageUrl,
        readingMinutes: post.readingMinutes,
        tags: post.tags,
        isPublished: true,
        publishedAt: new Date(post.publishedAt),
      },
    });
  }

  // Perfis RBAC de homologação (Expedição Operacional e Lojista B2B)
  const now = new Date();
  const operatorPwdHash = await hashPasswordArgon2id("CultiV!da#Op2026");
  const b2bPwdHash = await hashPasswordArgon2id("CultiV!da#B2B2026");

  await prisma.user.upsert({
    where: { email: "expedicao@cultividabr.com.br" },
    update: { role: "OPERATOR", status: "ACTIVE" },
    create: {
      fullName: "Operação Expedição Garibaldi",
      email: "expedicao@cultividabr.com.br",
      documentType: "CNPJ",
      documentNumber: "45421751000110",
      phone: "54994576161",
      birthDate: new Date("1990-04-15T00:00:00.000Z"),
      passwordHash: operatorPwdHash,
      role: "OPERATOR",
      status: "ACTIVE",
      emailVerifiedAt: now,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    },
  });

  await prisma.user.upsert({
    where: { email: "lojista@emporioserra.com.br" },
    update: { role: "B2B_RESELLER", status: "ACTIVE" },
    create: {
      fullName: "Empório Natural Serra Gaúcha",
      email: "lojista@emporioserra.com.br",
      documentType: "CNPJ",
      documentNumber: "11222333000181",
      phone: "54991234567",
      birthDate: new Date("1988-09-20T00:00:00.000Z"),
      passwordHash: b2bPwdHash,
      role: "B2B_RESELLER",
      status: "ACTIVE",
      emailVerifiedAt: now,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
    },
  });

  console.log("✅ Seed Cultivida Produtos Naturais concluído com sucesso!");
}

main()
  .catch((err) => {
    console.error("❌ Erro no seed Cultivida:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
