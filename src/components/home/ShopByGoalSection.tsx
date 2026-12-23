"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import type { CatalogProductDTO, GoalCollectionDTO } from "@/lib/catalog/seed-data";
import { ProductPackagingIllustration } from "./ProductPackagingIllustration";

interface ShopByGoalSectionProps {
  goals: GoalCollectionDTO[];
  products: CatalogProductDTO[];
  activeGoalSlug: string | null;
  onSelectGoal: (goalSlug: string) => void;
}

/**
 * Seção 4 (Frames 00:43–00:45 do vídeo):
 * "ESCOLHA PELO SEU OBJETIVO." em Bento Grid Assimétrico (1 card alto à esquerda +
 * 2 cards médios no topo direito + 1 card largo horizontal embaixo) sobre fundo claro #F7F5F0.
 */
export function ShopByGoalSection({
  goals,
  products,
  activeGoalSlug,
  onSelectGoal,
}: ShopByGoalSectionProps) {
  const goal1 = goals[0];
  const goal2 = goals[1];
  const goal3 = goals[2];
  const goal4 = goals[3];

  const getProductsForGoal = (g?: GoalCollectionDTO) =>
    g ? products.filter((p) => g.featuredProductSlugs.includes(p.slug)).slice(0, 2) : [];

  return (
    <section
      id="objetivos"
      className="scroll-mt-20 bg-[#0E1310] pt-4"
    >
      <div className="rounded-t-[2.75rem] bg-cultivida-linen py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-cultivida-botanical">
                Curadoria CultiVida
              </span>
              <h2 className="mt-2 font-display text-3xl font-extrabold uppercase leading-[1.02] tracking-tight text-cultivida-forest sm:text-5xl">
                ESCOLHA PELO{" "}
                <span className="text-[#7D4C23]">SEU OBJETIVO.</span>
              </h2>
            </div>
            <p className="max-w-sm text-sm text-cultivida-forest/70">
              Clique em qualquer objetivo para filtrar o catálogo com os cremes artesanais ideais para a sua rotina.
            </p>
          </div>

          {/* ASYMMETRIC BENTO GRID (Igual ao frame 00:44 do vídeo!) */}
          <div className="mt-10 grid gap-5 lg:grid-cols-12 lg:grid-rows-2">
            {/* Card 1 — Alto à Esquerda (row-span-2) com foto real Hero CultiVida */}
            {goal1 && (
              <motion.button
                type="button"
                whileHover={{ y: -5 }}
                onClick={() => onSelectGoal(goal1.slug)}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[2rem] border p-7 text-left transition lg:col-span-5 lg:row-span-2 ${
                  activeGoalSlug === goal1.slug
                    ? "border-[#7D4C23] bg-white ring-2 ring-[#7D4C23]"
                    : "border-cultivida-forest/10 bg-white shadow-card hover:shadow-floating"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span
                      className="inline-block rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white"
                      style={{ backgroundColor: goal1.accentHex }}
                    >
                      01 • Destaque da Casa
                    </span>
                    <h3 className="mt-3 font-display text-2xl font-extrabold uppercase text-cultivida-forest sm:text-3xl">
                      {goal1.title}
                    </h3>
                    <p className="mt-2 max-w-xs text-xs leading-relaxed text-cultivida-forest/70 sm:text-sm">
                      {goal1.subtitle}
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cultivida-linen text-cultivida-forest transition group-hover:bg-[#7D4C23] group-hover:text-white">
                    <ArrowUpRight className="h-5 w-5" />
                  </span>
                </div>

                {/* Foto oficial real CultiVida Coco & Caju */}
                <div className="relative mt-6 overflow-hidden rounded-3xl border border-cultivida-forest/10 bg-[#FAF4E8]">
                  <img
                    src="/images/cultivida/hero-coco-caju-banner.jpg"
                    alt="CultiVida Coco e Caju — Cultivando o que há de melhor em você"
                    className="h-64 w-full object-cover object-right transition-transform duration-500 group-hover:scale-105 sm:h-80"
                  />
                  <div className="absolute bottom-3 left-3 rounded-full bg-cultivida-forest/90 px-3.5 py-1.5 text-[11px] font-extrabold text-white backdrop-blur-md">
                    Coco & Caju • Amendoim
                  </div>
                </div>
              </motion.button>
            )}

            {/* Card 2 — Topo Meio (Foto Lifestyle Real Caju & Uva!) */}
            {goal2 && (
              <motion.button
                type="button"
                whileHover={{ y: -5 }}
                onClick={() => onSelectGoal(goal2.slug)}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[2rem] border p-6 text-left transition lg:col-span-4 ${
                  activeGoalSlug === goal2.slug
                    ? "border-[#5B3A70] bg-white ring-2 ring-[#5B3A70]"
                    : "border-cultivida-forest/10 bg-white shadow-card hover:shadow-floating"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white"
                      style={{ backgroundColor: goal2.accentHex }}
                    >
                      02 • Frutas & Cacau
                    </span>
                    <h3 className="mt-2 font-display text-xl font-extrabold uppercase text-cultivida-forest">
                      {goal2.title}
                    </h3>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cultivida-linen text-cultivida-forest transition group-hover:bg-[#5B3A70] group-hover:text-white">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>

                <div className="relative mt-4 overflow-hidden rounded-2xl">
                  <img
                    src="/images/cultivida/lifestyle-caju-uva.jpg"
                    alt="CultiVida Creme de Caju e Uva 190g e 45g"
                    className="h-44 w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
              </motion.button>
            )}

            {/* Card 3 — Topo Direito (Potes CultiVida flutuando) */}
            {goal3 && (
              <motion.button
                type="button"
                whileHover={{ y: -5 }}
                onClick={() => onSelectGoal(goal3.slug)}
                className={`group relative flex flex-col justify-between overflow-hidden rounded-[2rem] border p-6 text-left transition lg:col-span-3 ${
                  activeGoalSlug === goal3.slug
                    ? "border-[#C86D25] bg-white ring-2 ring-[#C86D25]"
                    : "border-cultivida-forest/10 bg-white shadow-card hover:shadow-floating"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white"
                      style={{ backgroundColor: goal3.accentHex }}
                    >
                      03 • Versátil
                    </span>
                    <h3 className="mt-2 font-display text-lg font-extrabold uppercase text-cultivida-forest">
                      {goal3.title}
                    </h3>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-cultivida-linen text-cultivida-forest transition group-hover:bg-[#C86D25] group-hover:text-white">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>

                <div className="mt-4 flex h-44 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FBF4E9] to-[#F3E2CA] p-2">
                  {getProductsForGoal(goal3).map((prod, idx) => (
                    <div
                      key={prod.id}
                      className={`transition-transform duration-300 group-hover:scale-110 ${
                        idx === 1 ? "-ml-6 mt-4 rotate-6" : "-rotate-6"
                      }`}
                    >
                      <ProductPackagingIllustration
                        primaryHex={prod.primaryHex}
                        creamFillHex={prod.creamFillHex}
                        productName={prod.name}
                        labelTopLine={prod.labelTopLine}
                        labelBottomLine={prod.labelBottomLine}
                        cutoutAssetPath={prod.cutoutAssetPath}
                        size="sm"
                      />
                    </div>
                  ))}
                </div>
              </motion.button>
            )}

            {/* Card 4 — Largo Horizontal embaixo à Direita (col-span-7) com foto Lineup Real */}
            {goal4 && (
              <motion.button
                type="button"
                whileHover={{ y: -5 }}
                onClick={() => onSelectGoal(goal4.slug)}
                className={`group relative grid items-center gap-5 overflow-hidden rounded-[2rem] border p-6 text-left transition sm:grid-cols-12 lg:col-span-7 ${
                  activeGoalSlug === goal4.slug
                    ? "border-cultivida-botanical bg-white ring-2 ring-cultivida-botanical"
                    : "border-cultivida-forest/10 bg-white shadow-card hover:shadow-floating"
                }`}
              >
                <div className="sm:col-span-6">
                  <span
                    className="inline-block rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white"
                    style={{ backgroundColor: goal4.accentHex }}
                  >
                    04 • Kits & Mini 45g
                  </span>
                  <h3 className="mt-3 font-display text-2xl font-extrabold uppercase text-cultivida-forest">
                    {goal4.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-cultivida-forest/70 sm:text-sm">
                    {goal4.subtitle}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-botanical">
                    <span>Explorar Kits CultiVida</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>

                <div className="overflow-hidden rounded-2xl sm:col-span-6">
                  <img
                    src="/images/cultivida/lineup-cremes-board.jpg"
                    alt="Linha completa de cremes CultiVida em moinho de pedra"
                    className="h-44 w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
              </motion.button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
