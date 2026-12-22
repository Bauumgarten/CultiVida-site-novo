"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";

const STORY_SLIDES = [
  {
    number: "01",
    tag: "MANHÃS NATURAIS",
    title: "CAJU & UVA NA MESA DE QUEM CUIDA DE SI.",
    summary:
      "Frutas frescas, castanhas selecionadas e pão artesanal: o pote 190g para compartilhar em família e o mini 45g para levar energia limpa a qualquer lugar.",
    surfaceHex: "#5B3A70",
    imageUrl: "/images/cultivida/lifestyle-caju-uva.jpg",
    imageAlt: "Mão segurando pote CultiVida Caju e Uva 190g e mini 45g com uvas frescas",
    caption: "Caju & Uva 190g + Mini 45g • Zero açúcar refinado",
  },
  {
    number: "02",
    tag: "MOINHO DE PEDRA",
    title: "CULTIVANDO O QUE HÁ DE MELHOR EM VOCÊ.",
    summary:
      "Somos uma marca humanizada, que não só oferece produtos, mas também constrói relações com você e sua saúde — sem atalhos industriais.",
    surfaceHex: "#7D4C23",
    imageUrl: "/images/cultivida/hero-coco-caju-banner.jpg",
    imageAlt: "Banner CultiVida Coco e Caju com splash cremoso e ingredientes naturais",
    caption: "Coco & Caju • Sem lactose, sem açúcar, sem glúten e vegano",
  },
  {
    number: "03",
    tag: "COLEÇÃO ARTESANAL",
    title: "CINCO SABORES PUROS, UM SÓ PROPÓSITO.",
    summary:
      "Amendoim, Coco & Caju, Caju & Cacau, Caju Puro e Caju & Uva: cada receita respeita o ingrediente original e entrega textura aveludada inconfundível.",
    surfaceHex: "#7D3B46",
    imageUrl: "/images/cultivida/lineup-cremes-board.jpg",
    imageAlt: "Linha completa de potes CultiVida sobre tábua de madeira artesanal",
    caption: "Produção artesanal em pequenos lotes • @cultividabr",
  },
  {
    number: "04",
    tag: "CONEXÃO & SAÚDE",
    title: "NUTRIÇÃO LIMPA PARA CADA MOVIMENTO.",
    summary:
      "Do pré-treino intenso ao café da tarde tranquilo, nossos cremes nutrem corpo e mente com gorduras boas, proteínas vegetais e prazer real.",
    surfaceHex: "#1E4D3B",
    imageUrl: "/images/cultivida/lifestyle-caju-uva.jpg",
    imageAlt: "Estilo de vida orgânico CultiVida",
    caption: "100% Plant-Based • Vidro reutilizável com tampa dourada",
  },
] as const;

const MARQUEE_ITEMS = [
  "COCO & CAJU",
  "CAJU & UVA",
  "CAJU & CACAU",
  "AMENDOIM",
  "CAJU PURO",
  "MOINHO DE PEDRA",
  "100% VEGANO",
  "ZERO AÇÚCAR",
];

/**
 * Seção 7 (Frames 00:55–00:58 do vídeo):
 * Faixa Marquee Cinética + Bloco Editorial Full-Bleed Colorido com contador 01/04 e fotos reais CultiVida!
 */
export function CultiVidaInMotionSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = STORY_SLIDES[activeIdx]!;

  const goPrev = () =>
    setActiveIdx((prev) => (prev - 1 + STORY_SLIDES.length) % STORY_SLIDES.length);
  const goNext = () => setActiveIdx((prev) => (prev + 1) % STORY_SLIDES.length);

  return (
    <div id="em-movimento" className="scroll-mt-20 overflow-hidden">
      {/* Faixa Cinética Marquee (Idêntica à transição do frame 00:55) */}
      <div className="border-y border-white/15 bg-cultivida-forest py-4 text-white">
        <motion.div
          animate={{ x: ["0%", "-50%"] }}
          transition={{ duration: 24, repeat: Infinity, ease: "linear" }}
          className="flex w-max items-center gap-8"
        >
          {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
            <span
              key={`${item}_${idx}`}
              className="flex items-center gap-8 font-display text-lg font-extrabold uppercase tracking-wider sm:text-2xl"
            >
              <span>{item}</span>
              <span className="text-amber-300">✦</span>
            </span>
          ))}
        </motion.div>
      </div>

      {/* Bloco Full-Bleed Colorido Interativo (Idêntico aos frames 00:56–00:58) */}
      <motion.section
        animate={{ backgroundColor: current.surfaceHex }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="relative py-20 text-white sm:py-28"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, rgba(255,255,255,0.3) 0%, transparent 45%)",
          }}
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Esquerda: Headline Editorial Gigante + Contador 01 / 04 + Navegação */}
            <div className="lg:col-span-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/20 px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.18em]">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{current.tag}</span>
              </span>

              <AnimatePresence mode="wait">
                <motion.div
                  key={current.number}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.35 }}
                >
                  <h2 className="mt-5 font-display text-3xl font-extrabold uppercase leading-[1.0] tracking-tight text-white sm:text-5xl">
                    {current.title}
                  </h2>
                  <p className="mt-5 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
                    {current.summary}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Contador estilo vídeo: 01 / 04 + barra de progresso + setas */}
              <div className="mt-8 flex items-center gap-5">
                <div className="flex items-baseline gap-1.5 font-display tabular-nums">
                  <span className="text-4xl font-extrabold text-white">
                    {current.number}
                  </span>
                  <span className="text-sm font-bold text-white/55">/ 04</span>
                </div>

                <div className="h-1 flex-1 max-w-[160px] overflow-hidden rounded-full bg-white/25">
                  <motion.div
                    animate={{ width: `${((activeIdx + 1) / STORY_SLIDES.length) * 100}%` }}
                    transition={{ duration: 0.4 }}
                    className="h-full rounded-full bg-white"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="História anterior"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white transition hover:bg-white hover:text-cultivida-forest"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Próxima história"
                    className="flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-black/15 text-white transition hover:bg-white hover:text-cultivida-forest"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Direita: Card Fotográfico Real CultiVida com Crossfade */}
            <div className="lg:col-span-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.number}
                  initial={{ opacity: 0, scale: 0.96, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: -10 }}
                  transition={{ duration: 0.4 }}
                  className="overflow-hidden rounded-[2.25rem] border border-white/20 bg-black/20 p-3 shadow-floating backdrop-blur-md"
                >
                  <div className="relative overflow-hidden rounded-[1.75rem]">
                    <img
                      src={current.imageUrl}
                      alt={current.imageAlt}
                      className="h-[340px] w-full object-cover sm:h-[420px]"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-6">
                      <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-[10px] font-extrabold uppercase tracking-widest text-white backdrop-blur-md">
                        CultiVida Real
                      </span>
                      <p className="mt-2 text-xs font-bold text-white sm:text-sm">
                        {current.caption}
                      </p>
                    </div>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </motion.section>
    </div>
  );
}
