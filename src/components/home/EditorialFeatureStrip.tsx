"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Cog, HeartHandshake, Leaf, ShieldCheck } from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import type { CatalogProductDTO } from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/service";
import { LayeredProductStage } from "./LayeredProductStage";

interface EditorialFeatureStripProps {
  product: CatalogProductDTO;
}

const PILLARS = [
  {
    icon: Cog,
    title: "MOAGEM LENTA EM PEDRA",
    desc: "Preserva óleos essenciais, nutrientes e atinge textura sedosa sem aquecimento destrutivo.",
  },
  {
    icon: Leaf,
    title: "ZERO ADITIVOS OCULTOS",
    desc: "Sem açúcar adicionado, sem óleo de palma, sem lactose, sem glúten e 100% vegano.",
  },
  {
    icon: HeartHandshake,
    title: "MARCA HUMANIZADA",
    desc: "Não só oferecemos produtos — construímos relações reais com você e sua saúde.",
  },
  {
    icon: ShieldCheck,
    title: "ORIGEM & FRESCOR DE LOTE",
    desc: "Produção artesanal em pequenos lotes com envio ágil e compra blindada via Mercado Pago.",
  },
] as const;

/**
 * Seção 3 (Frames 00:41–00:42 do vídeo):
 * Bloco escuro futurista-orgânico com produto flutuante à esquerda + manifesto forte e lista à direita.
 */
export function EditorialFeatureStrip({ product }: EditorialFeatureStripProps) {
  const { addItem } = useCart();
  const { notify } = useToast();
  const defaultVariant =
    product.variants.find((v) => v.isDefault) ?? product.variants[0]!;

  return (
    <section
      id="editorial"
      className="relative overflow-hidden bg-[#0E1310] py-20 text-cultivida-linen sm:py-28"
    >
      {/* Brilho ambiental orgânico-futurista */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-1/2 h-96 w-96 -translate-y-1/2 rounded-full bg-[#7D4C23]/30 blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 top-12 h-80 w-80 rounded-full bg-cultivida-botanical/25 blur-[120px]"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          {/* Esquerda: Produto em Destaque com Callouts Futuristas */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.6 }}
            className="relative rounded-[2.25rem] border border-white/10 bg-white/[0.03] p-6 backdrop-blur-md lg:col-span-5"
          >
            <LayeredProductStage
              product={product}
              stageTone="on-dark"
              showSplash={true}
              specCallout="MOINHO PEDRA"
            />
            <div className="mt-2 flex flex-wrap justify-center gap-2 text-[10px] font-extrabold uppercase tracking-widest text-amber-200/90">
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                190g Vidro Reutilizável
              </span>
              <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1">
                100% Plant-Based
              </span>
            </div>
          </motion.div>

          {/* Direita: Título de Impacto + Lista Estruturada + CTA Pill */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-80px" }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="lg:col-span-7"
          >
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.2em] text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Filosofia CultiVida • @cultividabr
            </span>

            <h2 className="mt-4 font-display text-3xl font-extrabold uppercase leading-[1.03] tracking-tight text-white sm:text-5xl">
              CREME ARTESANAL,{" "}
              <span className="bg-gradient-to-r from-amber-300 via-emerald-300 to-amber-200 bg-clip-text text-transparent">
                DIRETO DO MOINHO DE PEDRA
              </span>{" "}
              PARA A SUA MESA.
            </h2>

            <p className="mt-5 max-w-2xl text-sm leading-relaxed text-cultivida-linen/80 sm:text-base">
              Somos uma marca humanizada, que não só oferece produtos, mas também constrói relações com você e sua saúde. Cada pote combina pureza botânica e engenharia alimentar limpa.
            </p>

            {/* 4 Diferenciais com Borda Luminosa Sutil */}
            <div className="mt-8 grid gap-3.5 sm:grid-cols-2">
              {PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="group rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-amber-300/40 hover:bg-white/[0.07]"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-300/15 text-amber-300">
                        <Icon className="h-4 w-4" />
                      </span>
                      <h3 className="font-display text-xs font-extrabold tracking-wider text-white">
                        {item.title}
                      </h3>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-cultivida-linen/70">
                      {item.desc}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  addItem(product, defaultVariant, 1, true);
                  notify({
                    title: `${product.name} adicionado`,
                    description: `${defaultVariant.label} • ${formatBRL(defaultVariant.priceInCents)}`,
                    tone: "success",
                  });
                }}
                className="group inline-flex items-center gap-3 rounded-full bg-white py-2 pl-6 pr-2 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest shadow-floating transition hover:scale-[1.03] sm:text-sm"
              >
                <span>Conhecer {product.name}</span>
                <span className="tabular-nums text-cultivida-botanical">
                  {formatBRL(defaultVariant.priceInCents)}
                </span>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-cultivida-botanical text-white transition-transform group-hover:translate-x-0.5">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
