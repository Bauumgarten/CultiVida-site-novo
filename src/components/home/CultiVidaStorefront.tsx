"use client";

import React, { useState } from "react";
import type { StorefrontCatalogPayload } from "@/lib/catalog/service";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { MultiThemeHero } from "./MultiThemeHero";
import { EditorialFeatureStrip } from "./EditorialFeatureStrip";
import { ShopByGoalSection } from "./ShopByGoalSection";
import { RoutineTransparencySection } from "./RoutineTransparencySection";
import { DailyCatalogGrid } from "./DailyCatalogGrid";
import { CultiVidaInMotionSection } from "./CultiVidaInMotionSection";
import { FavoritesAndHouseTrioSection } from "./FavoritesAndHouseTrioSection";

interface CultiVidaStorefrontProps {
  catalog: StorefrontCatalogPayload;
}

export function CultiVidaStorefront({ catalog }: CultiVidaStorefrontProps) {
  const [activeGoalSlug, setActiveGoalSlug] = useState<string | null>(null);

  const heroProducts = catalog.products
    .filter((p) => p.isHeroFeatured)
    .sort((a, b) => (a.heroOrder ?? 99) - (b.heroOrder ?? 99));

  const editorialProduct =
    catalog.products.find((p) => p.isEditorialHighlight) ?? catalog.products[0]!;

  const favoriteProducts = catalog.products.filter((p) => p.isHouseFavorite);
  const trioProducts = catalog.products.filter((p) => p.isHouseTrio);

  const handleSelectGoal = (goalSlug: string) => {
    setActiveGoalSlug((prev) => (prev === goalSlug ? null : goalSlug));
    const el = document.getElementById("catalogo");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* 1. Header Fixo/Limpo + Busca + Conta + Selo MP + Drawer */}
      <SiteHeader products={catalog.products} />

      <main className="flex-1">
        {/* 2. Hero / Carrossel Interativo Multi-Tema */}
        <MultiThemeHero heroProducts={heroProducts.length > 0 ? heroProducts : catalog.products.slice(0, 4)} />

        {/* 3. Faixa Editorial com Destaque de Produto */}
        <EditorialFeatureStrip product={editorialProduct} />

        {/* 4. "Escolha pelo seu objetivo" */}
        <ShopByGoalSection
          goals={catalog.goals}
          products={catalog.products}
          activeGoalSlug={activeGoalSlug}
          onSelectGoal={handleSelectGoal}
        />

        {/* 5. "Leia o que vai na sua rotina" */}
        <RoutineTransparencySection
          spotlightProducts={heroProducts.length > 0 ? heroProducts : catalog.products.slice(0, 4)}
        />

        {/* 6. "Tudo para o seu dia a dia" (Catálogo em Grade) */}
        <DailyCatalogGrid
          categories={catalog.categories}
          goals={catalog.goals}
          products={catalog.products}
          activeGoalSlug={activeGoalSlug}
          onClearGoal={() => setActiveGoalSlug(null)}
        />

        {/* 7. Bloco Editorial Interativo ("CultiVida em Movimento") */}
        <CultiVidaInMotionSection />

        {/* 8. "Os favoritos da casa" & "Os três da casa" + CTA Final */}
        <FavoritesAndHouseTrioSection
          favoriteProducts={favoriteProducts.length > 0 ? favoriteProducts : catalog.products.slice(0, 4)}
          trioProducts={trioProducts.length >= 3 ? trioProducts : catalog.products.slice(0, 3)}
        />
      </main>

      <SiteFooter />
    </div>
  );
}
