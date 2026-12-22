"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cog,
  Leaf,
  MilkOff,
  QrCode,
  ShieldCheck,
  Sparkles,
  WheatOff,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import {
  CULTIVIDA_BRAND,
  type CatalogProductDTO,
} from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/service";
import { LayeredProductStage } from "./LayeredProductStage";
import { ProductPackagingIllustration } from "./ProductPackagingIllustration";

interface MultiThemeHeroProps {
  heroProducts: CatalogProductDTO[];
}

const TRUST_SEALS = [
  { label: "Sem lactose", icon: MilkOff },
  { label: "Sem glúten", icon: WheatOff },
  { label: "Zero conservantes", icon: Sparkles },
  { label: "100% Vegano", icon: Leaf },
  { label: "Moinho de pedra", icon: Cog },
] as const;

export function MultiThemeHero({ heroProducts }: MultiThemeHeroProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const { addItem } = useCart();
  const { notify } = useToast();

  useEffect(() => {
    if (paused || heroProducts.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroProducts.length);
    }, 6800);
    return () => window.clearInterval(timer);
  }, [paused, heroProducts.length]);

  const activeProduct = heroProducts[activeIndex] ?? heroProducts[0];
  if (!activeProduct) return null;

  const defaultVariant =
    activeProduct.variants.find((v) => v.isDefault) ?? activeProduct.variants[0]!;
  const isLight = activeProduct.isLightSurface;

  const handleQuickBuy = () => {
    addItem(activeProduct, defaultVariant, 1, true);
    notify({
      title: `${activeProduct.name} adicionado!`,
      description: `${defaultVariant.label} • Pix ${formatBRL(defaultVariant.pixPriceInCents)}`,
      tone: "success",
    });
  };

  return (
    <div className="relative">
      <motion.section
        aria-label="Destaques por sabor Cultivida"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        animate={{
          backgroundColor: activeProduct.primaryHex,
          color: activeProduct.textOnSurfaceHex,
        }}
        transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden"
      >
        {/* Textura luminosa adaptativa para temas claros (Coco & Caju) e escuros */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            backgroundImage: isLight
              ? "radial-gradient(circle at 65% 38%, rgba(31,110,58,0.16) 0%, transparent 52%), linear-gradient(to right, rgba(22,58,36,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(22,58,36,0.05) 1px, transparent 1px)"
              : `radial-gradient(circle at 62% 38%, rgba(255,255,255,0.24) 0%, transparent 48%), radial-gradient(circle at 12% 85%, ${activeProduct.secondaryHex} 0%, transparent 62%), linear-gradient(to right, rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.05) 1px, transparent 1px)`,
            backgroundSize: "100% 100%, 64px 64px, 64px 64px",
          }}
        />

        {/* Tipografia Watermark ao Fundo com contraste controlado */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-20 z-0 flex justify-center overflow-hidden select-none sm:bottom-24"
        >
          <AnimatePresence mode="wait">
            <motion.span
              key={activeProduct.watermarkWord}
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: isLight ? 0.08 : 0.13, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 1.03 }}
              transition={{ duration: 0.55 }}
              style={{ color: activeProduct.textOnSurfaceHex }}
              className="whitespace-nowrap font-display text-[17vw] font-extrabold uppercase leading-none tracking-tighter lg:text-[13vw]"
            >
              {activeProduct.watermarkWord}
            </motion.span>
          </AnimatePresence>
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-8 pt-10 sm:px-6 sm:pb-12 sm:pt-14 lg:px-8">
          <div className="grid items-center gap-6 lg:grid-cols-12 lg:gap-8">
            {/* Coluna Esquerda */}
            <div className="lg:col-span-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeProduct.slug}
                  initial={{ opacity: 0, x: -18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 14 }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span
                    className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em] backdrop-blur-md ${
                      isLight
                        ? "border-[#1F6E3A]/30 bg-[#1F6E3A]/10 text-[#163A24]"
                        : "border-white/25 bg-black/20 text-white"
                    }`}
                  >
                    <Sparkles
                      className={`h-3.5 w-3.5 ${
                        isLight ? "text-[#1F6E3A]" : "text-amber-300"
                      }`}
                    />
                    <span>{CULTIVIDA_BRAND.slogan.toUpperCase()}</span>
                  </span>

                  <h1 className="mt-5 font-display text-3xl font-extrabold uppercase leading-[1.0] tracking-tight sm:text-5xl lg:text-[3.65rem]">
                    {activeProduct.name}
                  </h1>

                  <p className="mt-4 max-w-lg text-sm leading-relaxed opacity-90 sm:text-base">
                    {activeProduct.shortDescription}
                  </p>

                  {/* Bloco Comercial Transparente: Preço Pix (-3%), Cartão 3x s/ juros e Estoque */}
                  <div
                    className={`mt-6 inline-flex flex-wrap items-center gap-3 rounded-2xl border px-4 py-3 text-xs backdrop-blur-md ${
                      isLight
                        ? "border-[#163A24]/15 bg-white/85 text-[#163A24]"
                        : "border-white/20 bg-black/25 text-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-extrabold">
                      <QrCode className={isLight ? "h-4 w-4 text-[#1F6E3A]" : "h-4 w-4 text-emerald-300"} />
                      <span className="text-base tabular-nums">
                        {formatBRL(defaultVariant.pixPriceInCents)}
                      </span>
                      <span className="opacity-80">no Pix (-3%)</span>
                    </div>
                    <span className="opacity-40">|</span>
                    <span className="font-semibold tabular-nums opacity-90">
                      {formatBRL(defaultVariant.priceInCents)} em até 3x sem juros
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        isLight
                          ? "bg-[#1F6E3A] text-white"
                          : "bg-emerald-400/20 text-emerald-200"
                      }`}
                    >
                      {defaultVariant.stockQuantity > 0
                        ? `Em estoque (${defaultVariant.stockQuantity})`
                        : "Esgotado"}
                    </span>
                  </div>

                  {/* CTA Principal + Controles */}
                  <div className="mt-7 flex flex-wrap items-center gap-3.5">
                    <button
                      type="button"
                      onClick={handleQuickBuy}
                      className={`group inline-flex items-center gap-3 rounded-full py-2 pl-6 pr-2 text-xs font-extrabold uppercase tracking-wider shadow-floating transition hover:scale-[1.02] sm:text-sm ${
                        isLight
                          ? "bg-[#163A24] text-[#FFFDF9]"
                          : "bg-white text-cultivida-forest"
                      }`}
                    >
                      <span>Adicionar ao Carrinho</span>
                      <span
                        className={`flex h-10 w-10 items-center justify-center rounded-full text-white transition-transform group-hover:translate-x-0.5 ${
                          isLight ? "bg-[#1F6E3A]" : ""
                        }`}
                        style={!isLight ? { backgroundColor: activeProduct.primaryHex } : undefined}
                      >
                        <ArrowRight className="h-4 w-4" />
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex(
                            (prev) => (prev - 1 + heroProducts.length) % heroProducts.length
                          )
                        }
                        aria-label="Sabor anterior"
                        className={`flex h-11 w-11 items-center justify-center rounded-full border transition ${
                          isLight
                            ? "border-[#163A24]/25 bg-white/70 text-[#163A24] hover:bg-[#163A24] hover:text-white"
                            : "border-white/30 bg-black/20 text-white hover:bg-white hover:text-cultivida-forest"
                        }`}
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveIndex((prev) => (prev + 1) % heroProducts.length)
                        }
                        aria-label="Próximo sabor"
                        className={`flex h-11 w-11 items-center justify-center rounded-full border transition ${
                          isLight
                            ? "border-[#163A24]/25 bg-white/70 text-[#163A24] hover:bg-[#163A24] hover:text-white"
                            : "border-white/30 bg-black/20 text-white hover:bg-white hover:text-cultivida-forest"
                        }`}
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center gap-2 text-[11px] font-semibold opacity-85">
                    <ShieldCheck
                      className={`h-4 w-4 ${isLight ? "text-[#1F6E3A]" : "text-emerald-300"}`}
                    />
                    <span>
                      Garibaldi/RS • Pix, Boleto e Cartões (Visa, Master, Elo, Amex, Diners, Hiper, Aura, Discover)
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Coluna Direita: Pote Cultivida 3D */}
            <div className="relative lg:col-span-6">
              <LayeredProductStage
                product={activeProduct}
                stageTone={isLight ? "on-light" : "on-dark"}
                showSplash={true}
                specCallout="190G PURO"
              />
            </div>
          </div>

          {/* Seletor Inferior dos 5 Sabores Reais Cultivida */}
          <div
            role="tablist"
            aria-label="Selecionar sabor Cultivida"
            className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"
          >
            {heroProducts.map((item, index) => {
              const isSelected = index === activeIndex;
              const defVar = item.variants.find((v) => v.isDefault) ?? item.variants[0]!;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setActiveIndex(index)}
                  className={`group relative flex items-center gap-2.5 rounded-2xl border p-2.5 text-left transition-all duration-300 ${
                    isSelected
                      ? "border-[#1F6E3A] bg-white text-cultivida-forest shadow-floating -translate-y-1 ring-2 ring-[#1F6E3A]/40"
                      : isLight
                      ? "border-[#163A24]/15 bg-white/60 text-[#163A24] hover:bg-white"
                      : "border-white/25 bg-black/25 text-white backdrop-blur-md hover:bg-black/35"
                  }`}
                >
                  <div className="-my-1.5 shrink-0 transition-transform duration-300 group-hover:scale-105">
                    <ProductPackagingIllustration
                      primaryHex={item.primaryHex}
                      creamFillHex={item.creamFillHex}
                      productName={item.name}
                      labelTopLine={item.labelTopLine}
                      labelBottomLine={item.labelBottomLine}
                      cutoutAssetPath={item.cutoutAssetPath}
                      size="sm"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xs font-extrabold">
                      {item.name.replace(/^Creme de /i, "")}
                    </p>
                    <p className="mt-0.5 text-[11px] font-extrabold tabular-nums opacity-90">
                      Pix {formatBRL(defVar.pixPriceInCents)}
                    </p>
                    <p className="text-[10px] tabular-nums opacity-70">
                      ou {formatBRL(defVar.priceInCents)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-6 flex justify-center">
            <a
              href="#catalogo"
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] opacity-80 transition hover:opacity-100"
            >
              <span>Ver Linha Completa</span>
              <ChevronDown className="h-4 w-4 animate-bounce" />
            </a>
          </div>
        </div>
      </motion.section>

      {/* Faixa Oficial de Garantias Naturais Cultivida */}
      <div className="border-y border-white/10 bg-[#163A24] py-4 text-[#FFFDF9]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-3 px-4 sm:justify-between sm:px-6 lg:px-8">
          {TRUST_SEALS.map((seal) => {
            const Icon = seal.icon;
            return (
              <div
                key={seal.label}
                className="flex items-center gap-2.5 text-xs font-semibold tracking-wide sm:text-sm"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-300/30 bg-white/10 text-emerald-200">
                  <Icon className="h-4 w-4" />
                </span>
                <span>{seal.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
