"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Check, Plus, QrCode, X } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import type {
  CatalogCategoryDTO,
  CatalogProductDTO,
  GoalCollectionDTO,
} from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/service";
import { ProductPackagingIllustration } from "./ProductPackagingIllustration";

interface DailyCatalogGridProps {
  categories: CatalogCategoryDTO[];
  goals: GoalCollectionDTO[];
  products: CatalogProductDTO[];
  activeGoalSlug: string | null;
  onClearGoal: () => void;
}

export function ProductCatalogCard({ product }: { product: CatalogProductDTO }) {
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0]!;
  const [selectedVariantId, setSelectedVariantId] = useState(defaultVariant.id);
  const [justAdded, setJustAdded] = useState(false);

  const { addItem } = useCart();
  const { notify } = useToast();

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;

  const weightTag = activeVariant.label.includes("45g") ? "45g" : "190g";
  const isLight = product.isLightSurface;
  const outOfStock = activeVariant.stockQuantity <= 0;

  const handleQuickAdd = () => {
    if (outOfStock) return;
    addItem(product, activeVariant, 1, false);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1100);
    notify({
      title: `${product.name} adicionado`,
      description: `${activeVariant.label} • Pix ${formatBRL(activeVariant.pixPriceInCents)}`,
      tone: "success",
    });
  };

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -6 }}
      transition={{ duration: 0.3 }}
      style={{
        background: `linear-gradient(165deg, ${product.primaryHex} 0%, ${product.secondaryHex} 100%)`,
        color: product.textOnSurfaceHex,
      }}
      className={`group relative mt-10 flex flex-col justify-between rounded-[2rem] border p-5 shadow-card transition-shadow hover:shadow-floating ${
        isLight ? "border-[#163A24]/15" : "border-white/10"
      }`}
    >
      <div>
        {/* Pote Recortado / Vetorial Saltando do Topo */}
        <div className="relative -mt-14 mb-2 flex justify-center transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-105">
          <ProductPackagingIllustration
            primaryHex={product.primaryHex}
            creamFillHex={product.creamFillHex}
            productName={product.name}
            labelTopLine={product.labelTopLine}
            labelBottomLine={product.labelBottomLine}
            cutoutAssetPath={product.cutoutAssetPath}
            weightLabel={weightTag}
            size="md"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
              isLight
                ? "bg-[#1F6E3A] text-white"
                : "bg-white/15 text-white/95 backdrop-blur-sm"
            }`}
          >
            {product.categoryName}
          </span>

          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
              outOfStock
                ? "bg-red-600 text-white"
                : isLight
                ? "bg-[#163A24]/10 text-[#163A24]"
                : "bg-black/25 text-emerald-200"
            }`}
          >
            {outOfStock ? "Sem estoque" : `${activeVariant.stockQuantity} em estoque`}
          </span>
        </div>

        <h3 className="mt-2.5 font-display text-lg font-extrabold uppercase leading-tight tracking-tight">
          {product.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed opacity-85">
          {product.subtitle}
        </p>
      </div>

      {/* Seletores 190g / 45g + Preço Pix & 3x Sem Juros + Botão `+` */}
      <div className="mt-5">
        <div
          role="radiogroup"
          aria-label={`Apresentação de ${product.name}`}
          className="flex flex-wrap gap-1.5"
        >
          {product.variants.map((variant) => {
            const isActive = variant.id === activeVariant.id;
            return (
              <button
                key={variant.id}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setSelectedVariantId(variant.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold transition ${
                  isActive
                    ? isLight
                      ? "bg-[#163A24] text-white shadow-sm"
                      : "bg-white text-cultivida-forest shadow-sm"
                    : isLight
                    ? "border border-[#163A24]/25 bg-white/60 text-[#163A24]"
                    : "border border-white/25 bg-black/20 text-white/90 hover:bg-white/15"
                }`}
              >
                {variant.label}
              </button>
            );
          })}
        </div>

        <div
          className={`mt-4 flex items-end justify-between border-t pt-4 ${
            isLight ? "border-[#163A24]/15" : "border-white/15"
          }`}
        >
          <div>
            <div className="flex items-center gap-1">
              <QrCode
                className={`h-3.5 w-3.5 ${
                  isLight ? "text-[#1F6E3A]" : "text-emerald-300"
                }`}
              />
              <span className="font-display text-2xl font-extrabold tabular-nums">
                {formatBRL(activeVariant.pixPriceInCents)}
              </span>
              <span className="text-[10px] font-extrabold uppercase opacity-85">no Pix</span>
            </div>
            <span className="mt-0.5 block text-[11px] font-semibold tabular-nums opacity-85">
              {formatBRL(activeVariant.priceInCents)} • até 3x de{" "}
              {formatBRL(Math.ceil(activeVariant.priceInCents / 3))} s/ juros
            </span>
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={handleQuickAdd}
            aria-label={`Adicionar ${product.name} (${activeVariant.label}) ao carrinho`}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-lg transition-all disabled:opacity-40 ${
              justAdded
                ? "scale-110 bg-emerald-500 text-white"
                : isLight
                ? "bg-[#1F6E3A] text-white hover:scale-110 hover:bg-[#163A24]"
                : "bg-white text-cultivida-forest hover:scale-110 hover:bg-amber-200"
            }`}
          >
            {justAdded ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function DailyCatalogGrid({
  categories,
  goals,
  products,
  activeGoalSlug,
  onClearGoal,
}: DailyCatalogGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const activeGoal = goals.find((g) => g.slug === activeGoalSlug) ?? null;

  const visibleProducts = products.filter((p) => {
    if (selectedCategory !== "all" && p.categorySlug !== selectedCategory) {
      return false;
    }
    if (activeGoalSlug && !p.goalSlugs.includes(activeGoalSlug)) {
      return false;
    }
    return true;
  });

  return (
    <section id="catalogo" className="scroll-mt-20 bg-[#080A09] pt-4">
      <div className="rounded-t-[2.75rem] bg-[#F7F3EB] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#1F5C38]">
                Nossos Produtos • Garibaldi/RS
              </span>
              <h2 className="mt-2 font-display text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-cultivida-forest sm:text-5xl">
                CREMES PUROS{" "}
                <span className="text-[#8F3D22]">DE CASTANHAS.</span>
              </h2>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                  selectedCategory === "all"
                    ? "bg-[#1F5C38] text-white shadow-sm"
                    : "border border-cultivida-forest/15 bg-white text-cultivida-forest hover:border-[#1F5C38]"
                }`}
              >
                Todos ({products.length})
              </button>
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.slug)}
                    style={
                      isSelected
                        ? { backgroundColor: cat.accentHex, color: cat.badgeTextHex }
                        : undefined
                    }
                    className={`rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
                      isSelected
                        ? "shadow-sm"
                        : "border border-cultivida-forest/15 bg-white text-cultivida-forest hover:border-cultivida-forest/40"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          {activeGoal && (
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-[#1F5C38]/30 bg-white px-4 py-2 text-xs font-bold text-cultivida-forest shadow-sm">
              <span>
                Objetivo ativo:{" "}
                <strong className="text-[#1F5C38]">{activeGoal.title}</strong>
              </span>
              <button
                type="button"
                onClick={onClearGoal}
                className="inline-flex items-center gap-1 rounded-full bg-[#F7F3EB] px-2 py-0.5 text-[11px] hover:bg-cultivida-sage"
              >
                <X className="h-3 w-3" />
                Limpar
              </button>
            </div>
          )}

          <div className="mt-12 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => (
              <ProductCatalogCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
