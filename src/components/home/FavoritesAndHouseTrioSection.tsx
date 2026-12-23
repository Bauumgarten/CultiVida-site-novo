"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Droplets,
  Leaf,
  Plus,
  Sparkles,
  Star,
  UserPlus,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import type { CatalogProductDTO } from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/format";
import { ProductPackagingIllustration } from "./ProductPackagingIllustration";

interface FavoritesAndHouseTrioSectionProps {
  favoriteProducts: CatalogProductDTO[];
  trioProducts: CatalogProductDTO[];
}

/**
 * Seção 8 (Frames 00:59–01:05 do vídeo):
 * 8A: "OS FAVORITOS DA CASA." em dark mode futurista com cards glassmórficos.
 * 8B: "OS TRÊS DA CASA." com trio monumental de potes CultiVida + splashes e elementos flutuantes.
 * 8C: Banner CTA final futurista-orgânico "PRONTO PARA CULTIVAR SUA MELHOR ROTINA?".
 */
export function FavoritesAndHouseTrioSection({
  favoriteProducts,
  trioProducts,
}: FavoritesAndHouseTrioSectionProps) {
  const { addItem, openDrawer } = useCart();
  const { notify } = useToast();

  const trioTotalCents = trioProducts.slice(0, 3).reduce((sum, p) => {
    const def = p.variants.find((v) => v.isDefault) ?? p.variants[0]!;
    return sum + def.priceInCents;
  }, 0);

  const handleAddCompleteTrio = () => {
    for (const prod of trioProducts.slice(0, 3)) {
      const def = prod.variants.find((v) => v.isDefault) ?? prod.variants[0]!;
      addItem(prod, def, 1, false);
    }
    openDrawer();
    notify({
      title: "Os Três da Casa adicionados!",
      description: "Coco & Caju, Caju & Uva e Caju & Cacau prontos na sua sacola.",
      tone: "success",
    });
  };

  return (
    <div id="favoritos" className="scroll-mt-20 bg-[#0A0E0C] text-white">
      {/* 8A: OS FAVORITOS DA CASA (Dark Mode Elegante — Frames 00:59–01:01) */}
      <section className="py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-300">
                Mais Amados por @cultividabr
              </span>
              <h2 className="mt-2 font-display text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-white sm:text-5xl">
                OS FAVORITOS{" "}
                <span className="text-amber-300">DA CASA.</span>
              </h2>
            </div>
            <p className="max-w-sm text-xs leading-relaxed text-white/65 sm:text-sm">
              Os cremes artesanais com maior taxa de recompra — escolha 190g para sua despensa ou 45g para testar.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {favoriteProducts.slice(0, 4).map((prod) => {
              const defVar =
                prod.variants.find((v) => v.isDefault) ?? prod.variants[0]!;
              return (
                <motion.div
                  key={prod.id}
                  whileHover={{ y: -6 }}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-[2rem] border border-white/12 bg-white/[0.04] p-5 backdrop-blur-md transition hover:border-white/30"
                >
                  {/* Glow de fundo na cor do sabor */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -top-10 left-1/2 h-36 w-36 -translate-x-1/2 rounded-full opacity-35 blur-3xl transition-opacity group-hover:opacity-60"
                    style={{ backgroundColor: prod.primaryHex }}
                  />

                  <div className="relative z-10">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-0.5 text-amber-300">
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <Star className="h-3.5 w-3.5 fill-current" />
                        <span className="ml-1 text-[11px] font-bold tabular-nums text-white/85">
                          5.0
                        </span>
                      </div>
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase"
                        style={{
                          backgroundColor: prod.primaryHex,
                          color: prod.isLightSurface ? prod.textOnSurfaceHex : "#FFFFFF",
                        }}
                      >
                        {defVar.label}
                      </span>
                    </div>

                    <div className="my-5 flex justify-center transition-transform duration-300 group-hover:scale-105">
                      <ProductPackagingIllustration
                        primaryHex={prod.primaryHex}
                        creamFillHex={prod.creamFillHex}
                        productName={prod.name}
                        labelTopLine={prod.labelTopLine}
                        labelBottomLine={prod.labelBottomLine}
                        cutoutAssetPath={prod.cutoutAssetPath}
                        size="md"
                      />
                    </div>

                    <h3 className="font-display text-base font-extrabold uppercase text-white">
                      {prod.name}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs text-white/65">
                      {prod.subtitle}
                    </p>
                  </div>

                  <div className="relative z-10 mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <div>
                      <span className="block font-display text-xl font-extrabold tabular-nums text-white">
                        {formatBRL(defVar.priceInCents)}
                      </span>
                      <span className="block text-[11px] font-bold tabular-nums text-emerald-300">
                        Pix {formatBRL(defVar.pixPriceInCents)} (-3%)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addItem(prod, defVar, 1, true);
                        notify({
                          title: `${prod.name} adicionado`,
                          description: `${defVar.label} • ${formatBRL(defVar.priceInCents)}`,
                          tone: "success",
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-cultivida-forest transition hover:bg-amber-300"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8B: "OS TRÊS DA CASA." — Bloco Monumental com Trio + Elementos Flutuantes (Frames 01:02–01:04) */}
      <section className="relative overflow-hidden py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, rgba(125, 76, 35, 0.55) 0%, rgba(31, 110, 58, 0.25) 45%, #0A0E0C 80%)",
          }}
        />

        {/* Elementos Orgânicos Flutuantes nas Bordas */}
        <motion.div
          aria-hidden="true"
          animate={{ y: [0, -14, 0], rotate: [-12, -4, -12] }}
          transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute left-8 top-16 hidden h-16 w-16 items-center justify-center rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl lg:flex"
        >
          <Leaf className="h-8 w-8 text-emerald-300" />
        </motion.div>
        <motion.div
          aria-hidden="true"
          animate={{ y: [0, 14, 0], rotate: [12, 4, 12] }}
          transition={{ duration: 6.5, repeat: Infinity, ease: "easeInOut" }}
          className="pointer-events-none absolute right-10 top-20 hidden h-16 w-16 items-center justify-center rounded-3xl border border-white/20 bg-white/10 backdrop-blur-xl lg:flex"
        >
          <Droplets className="h-8 w-8 text-amber-300" />
        </motion.div>

        <div className="relative z-10 mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-amber-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Combo Assinatura • 3x 190g</span>
          </span>

          <h2 className="mt-4 font-display text-4xl font-extrabold uppercase leading-[0.98] tracking-tight text-white sm:text-6xl">
            OS TRÊS DA CASA.
          </h2>

          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
            Coco & Caju, Caju & Uva e Caju & Cacau lado a lado na sua mesa. Três receitas icônicas em moinho de pedra para transformar cada refeição.
          </p>

          {/* Trio Monumental de Potes */}
          <div className="my-12 flex flex-wrap items-end justify-center gap-3 sm:gap-6">
            {trioProducts.slice(0, 3).map((prod, index) => (
              <motion.div
                key={prod.id}
                animate={{ y: [0, index === 1 ? -12 : -7, 0] }}
                transition={{
                  duration: 4.8 + index * 0.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
                className={`flex flex-col items-center ${
                  index === 1 ? "z-20 sm:-translate-y-4 sm:scale-110" : "z-10"
                }`}
              >
                <ProductPackagingIllustration
                  primaryHex={prod.primaryHex}
                  creamFillHex={prod.creamFillHex}
                  productName={prod.name}
                  labelTopLine={prod.labelTopLine}
                  labelBottomLine={prod.labelBottomLine}
                  cutoutAssetPath={prod.cutoutAssetPath}
                  showSplash={index === 1}
                  size="md"
                />
                <span className="mt-2 rounded-full border border-white/20 bg-black/40 px-3.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white backdrop-blur-md">
                  {prod.name.replace(/^Creme de /i, "")}
                </span>
              </motion.div>
            ))}
          </div>

          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <button
              type="button"
              onClick={handleAddCompleteTrio}
              className="group inline-flex w-full items-center justify-center gap-3 rounded-full bg-white py-2 pl-7 pr-2 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest shadow-floating transition hover:scale-[1.03] sm:w-auto sm:text-sm"
            >
              <span>Garantir Os Três da Casa</span>
              <span className="tabular-nums text-cultivida-botanical">
                {formatBRL(trioTotalCents)}
              </span>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cultivida-botanical text-white">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>

            <Link
              href="/cadastro"
              className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/30 bg-white/10 px-7 py-4 text-xs font-extrabold uppercase tracking-wider text-white backdrop-blur-md transition hover:bg-white/20 sm:w-auto sm:text-sm"
            >
              <UserPlus className="h-4 w-4" />
              <span>Abrir Conta CultiVida</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 8C: Banner CTA Final Minimal-Futurista (Frame 01:05 do vídeo!) */}
      <section className="border-t border-white/10 bg-[#060807] py-16 sm:py-20">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-4 sm:px-6 lg:flex-row lg:items-center lg:px-8">
          <div>
            <h2 className="font-display text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-white sm:text-5xl">
              PRONTO PARA CULTIVAR{" "}
              <span className="text-emerald-400">SUA MELHOR ROTINA?</span>
            </h2>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/#catalogo"
                className="inline-flex items-center gap-2 rounded-full bg-cultivida-botanical px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-emerald-500"
              >
                <span>Ver Todos os Sabores</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/cadastro"
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-white/10"
              >
                <span>Criar Conta com 10% OFF</span>
              </Link>
            </div>
          </div>

          {/* Monograma Futurista CultiVida (Equivalente ao G gigante no frame 01:05) */}
          <div
            aria-hidden="true"
            className="hidden select-none items-center justify-center rounded-3xl border border-emerald-400/20 bg-emerald-400/5 px-8 py-4 lg:flex"
          >
            <span className="font-display text-7xl font-extrabold tracking-tighter text-emerald-400/80">
              CV
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
