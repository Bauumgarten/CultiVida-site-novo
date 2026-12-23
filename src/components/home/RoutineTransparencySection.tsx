"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, FlaskConical, ScanLine } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import type { CatalogProductDTO } from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/format";
import { LayeredProductStage } from "./LayeredProductStage";

interface RoutineTransparencySectionProps {
  spotlightProducts: CatalogProductDTO[];
}

/**
 * Seção 5 (Frames 00:46–00:48 do vídeo):
 * "LEIA O QUE VAI NO SEU POTE." — Palco futurista Obsidian (#080A09) com feixe de luz/scanner
 * centralizado no produto, chamada à esquerda com pill CTA e métricas limpas empilhadas à direita.
 */
export function RoutineTransparencySection({
  spotlightProducts,
}: RoutineTransparencySectionProps) {
  const initialIdx = Math.max(
    0,
    spotlightProducts.findIndex((p) => p.isRoutineSpotlight)
  );
  const [selectedIdx, setSelectedIdx] = useState(initialIdx);
  const { addItem } = useCart();
  const { notify } = useToast();

  const current = spotlightProducts[selectedIdx] ?? spotlightProducts[0];
  if (!current) return null;

  const defaultVar =
    current.variants.find((v) => v.isDefault) ?? current.variants[0]!;

  return (
    <section
      id="transparencia"
      className="relative scroll-mt-20 overflow-hidden bg-[#080A09] py-20 text-cultivida-linen sm:py-28"
    >
      {/* Feixe luminoso central futurista na cor do sabor ativo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[540px] w-[540px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-[130px] transition-colors duration-700"
        style={{ backgroundColor: current.primaryHex }}
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Seletor rápido de fórmula para inspecionar no Scanner */}
        <div className="mb-12 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-300">
            <ScanLine className="h-4 w-4" />
            <span>Raio-X do Rótulo Limpo CultiVida</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {spotlightProducts.slice(0, 5).map((prod, idx) => (
              <button
                key={prod.id}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                style={
                  idx === selectedIdx
                    ? {
                        backgroundColor: prod.primaryHex,
                        color: prod.isLightSurface ? prod.textOnSurfaceHex : "#FFFFFF",
                      }
                    : undefined
                }
                className={`rounded-full px-4 py-1.5 text-xs font-extrabold uppercase tracking-wider transition ${
                  idx === selectedIdx
                    ? "shadow-lg"
                    : "border border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
                }`}
              >
                {prod.name.replace(/^Creme de /i, "")}
              </button>
            ))}
          </div>
        </div>

        {/* Layout Tripartido Exato do Frame 00:47 */}
        <div className="grid items-center gap-10 lg:grid-cols-12">
          {/* Coluna Esquerda */}
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-[1.0] tracking-tight text-white sm:text-5xl">
              LEIA O QUE VAI{" "}
              <span style={{ color: current.creamFillHex }}>NO SEU POTE.</span>
            </h2>

            <p className="mt-5 text-sm leading-relaxed text-white/75 sm:text-base">
              Sem letras miúdas, sem óleo de palma, sem açúcar disfarçado e sem conservantes. Apenas ingredientes reais que você conhece pelo nome em{" "}
              <strong className="text-white">{current.name}</strong>.
            </p>

            <div className="mt-6 flex items-center gap-2 text-xs font-bold text-emerald-300">
              <FlaskConical className="h-4 w-4" />
              <span>Moagem artesanal a frio em moinho de pedra</span>
            </div>

            <button
              type="button"
              onClick={() => {
                addItem(current, defaultVar, 1, true);
                notify({
                  title: `${current.name} adicionado`,
                  description: `${defaultVar.label} • ${formatBRL(defaultVar.priceInCents)} (Pix ${formatBRL(defaultVar.pixPriceInCents)})`,
                  tone: "success",
                });
              }}
              style={{
                backgroundColor: current.primaryHex,
                color: current.isLightSurface ? current.textOnSurfaceHex : "#FFFFFF",
              }}
              className="group mt-8 inline-flex items-center gap-3 rounded-full py-2 pl-6 pr-2 text-xs font-extrabold uppercase tracking-wider shadow-floating transition hover:scale-[1.03] sm:text-sm"
            >
              <span>Ver & Levar</span>
              <span className="tabular-nums">{formatBRL(defaultVar.priceInCents)}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-cultivida-forest">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          </div>

          {/* Coluna Central: Pote em Destaque + Linha Scanner Animada */}
          <div className="relative lg:col-span-4">
            <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-white/[0.03] p-4 backdrop-blur-sm">
              {/* Linha scanner futurista sutil */}
              <motion.div
                aria-hidden="true"
                animate={{ top: ["8%", "88%", "8%"] }}
                transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }}
                className="pointer-events-none absolute inset-x-4 z-30 h-[1.5px] bg-gradient-to-r from-transparent via-emerald-300/75 to-transparent"
              />
              <LayeredProductStage
                product={current}
                stageTone="on-dark"
                showSplash={true}
                specCallout="CLEAN LABEL"
              />
            </div>
          </div>

          {/* Coluna Direita: Métricas Empilhadas com Hairlines (Estilo Frame 00:47) */}
          <div className="divide-y divide-white/15 lg:col-span-4">
            {current.routineSpecs.map((spec) => (
              <div key={spec.metric} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-2xl font-extrabold tabular-nums text-white sm:text-3xl">
                    {spec.value}
                  </span>
                  <span className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-300">
                    {spec.metric}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-white/65">
                  {spec.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
