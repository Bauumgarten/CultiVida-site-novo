"use client";

import React from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { Award, Droplets, Leaf, Sparkles, Sprout } from "lucide-react";
import type { CatalogProductDTO, FloatingElementSpec } from "@/lib/catalog/seed-data";
import { ProductPackagingIllustration } from "./ProductPackagingIllustration";

interface LayeredProductStageProps {
  product: CatalogProductDTO;
  stageTone?: "on-dark" | "on-light";
  compact?: boolean;
  showSplash?: boolean;
  specCallout?: string;
}

const POSITION_CLASSES: Record<FloatingElementSpec["position"], string> = {
  "top-left": "-left-1 top-4 sm:left-2 sm:top-6",
  "top-right": "-right-1 top-6 sm:right-2 sm:top-8",
  "mid-left": "-left-3 top-1/2 -translate-y-1/2 sm:left-0",
  "mid-right": "-right-3 top-1/2 -translate-y-1/2 sm:right-0",
  "bottom-left": "left-1 bottom-6 sm:left-3 sm:bottom-8",
  "bottom-right": "right-1 bottom-5 sm:right-3 sm:bottom-7",
};

function FloatingBotanicalToken({
  item,
  stageTone,
  index,
}: {
  item: FloatingElementSpec;
  stageTone: "on-dark" | "on-light";
  index: number;
}) {
  if (item.kind === "badge") {
    return (
      <motion.div
        animate={{
          y: [0, index % 2 === 0 ? -8 : 8, 0],
          rotate: [item.rotateDeg, item.rotateDeg + 2.5, item.rotateDeg],
        }}
        transition={{
          duration: 5.4 + index * 0.6,
          repeat: Infinity,
          ease: "easeInOut",
        }}
        className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] shadow-floating backdrop-blur-xl ${
          stageTone === "on-dark"
            ? "border-white/30 bg-white/95 text-cultivida-forest"
            : "border-cultivida-forest/15 bg-cultivida-forest text-cultivida-linen"
        }`}
      >
        <Award className="h-3.5 w-3.5 text-cultivida-botanical" />
        <span>{item.label ?? "MOINHO DE PEDRA"}</span>
      </motion.div>
    );
  }

  const Icon =
    item.kind === "drop"
      ? Droplets
      : item.kind === "seed" || item.kind === "root"
      ? Sparkles
      : item.kind === "herb"
      ? Sprout
      : Leaf;

  return (
    <motion.div
      animate={{
        y: [0, index % 2 === 0 ? -11 : 10, 0],
        rotate: [item.rotateDeg, item.rotateDeg + (index % 2 === 0 ? 7 : -7), item.rotateDeg],
      }}
      transition={{
        duration: 4.8 + index * 0.7,
        repeat: Infinity,
        ease: "easeInOut",
      }}
      style={{ transform: `scale(${item.scale})` }}
      className={`flex h-12 w-12 items-center justify-center rounded-2xl border shadow-floating backdrop-blur-xl sm:h-14 sm:w-14 ${
        stageTone === "on-dark"
          ? "border-white/25 bg-white/10"
          : "border-cultivida-forest/12 bg-white/90"
      }`}
    >
      <Icon
        className="h-5 w-5 sm:h-6 sm:w-6"
        style={{
          color: stageTone === "on-dark" ? item.colorHex : "#1F6E3A",
        }}
      />
    </motion.div>
  );
}

/**
 * Palco 3D futurista-orgânico: une rotação suave de perspectiva no ponteiro,
 * anéis orbitais luminosos, splash cremoso CultiVida e badges flutuantes estilo vídeo de referência.
 */
export function LayeredProductStage({
  product,
  stageTone = "on-dark",
  compact = false,
  showSplash = true,
  specCallout = "190G PURO",
}: LayeredProductStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);

  const smoothX = useSpring(pointerX, { stiffness: 120, damping: 20 });
  const smoothY = useSpring(pointerY, { stiffness: 120, damping: 20 });

  const productOffsetX = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const productOffsetY = useTransform(smoothY, [-0.5, 0.5], [-10, 10]);
  const rotateY = useTransform(smoothX, [-0.5, 0.5], [-10, 10]);
  const rotateX = useTransform(smoothY, [-0.5, 0.5], [8, -8]);
  const orbitOffsetX = useTransform(smoothX, [-0.5, 0.5], [18, -18]);
  const orbitOffsetY = useTransform(smoothY, [-0.5, 0.5], [16, -16]);

  const handleMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = (event.clientX - rect.left) / rect.width - 0.5;
    const ny = (event.clientY - rect.top) / rect.height - 0.5;
    pointerX.set(nx);
    pointerY.set(ny);
  };

  const handleMouseLeave = () => {
    pointerX.set(0);
    pointerY.set(0);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      aria-label={`Composição 3D em camadas de ${product.name}`}
      className={`perspective-1000 relative mx-auto flex items-center justify-center ${
        compact ? "h-72 w-full max-w-xs" : "h-[360px] w-full max-w-[440px] sm:h-[430px]"
      }`}
    >
      {/* Aura Holográfica Orgânica */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-4 rounded-full blur-3xl transition-colors duration-700"
        style={{
          background:
            stageTone === "on-dark"
              ? `radial-gradient(circle, rgba(255,255,255,0.26) 0%, ${product.creamFillHex}44 52%, transparent 74%)`
              : `radial-gradient(circle, ${product.creamFillHex}45 0%, ${product.primaryHex}18 55%, transparent 75%)`,
        }}
      />

      {/* Anéis orbitais futuristas */}
      <motion.div
        aria-hidden="true"
        animate={{ rotate: 360 }}
        transition={{ duration: 40, repeat: Infinity, ease: "linear" }}
        className={`pointer-events-none absolute h-72 w-72 rounded-full border border-dashed sm:h-88 sm:w-88 ${
          stageTone === "on-dark" ? "border-white/20" : "border-cultivida-forest/15"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-56 w-56 rounded-full border sm:h-64 sm:w-64 ${
          stageTone === "on-dark" ? "border-white/10" : "border-cultivida-forest/10"
        }`}
      />

      {/* Pote Oficial CultiVida em Camada Central 3D */}
      <motion.div
        key={product.slug}
        initial={{ opacity: 0, y: 22, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        style={{ x: productOffsetX, y: productOffsetY, rotateX, rotateY }}
        className="relative z-20"
      >
        <motion.div
          animate={{ y: [0, -8, 0] }}
          transition={{ duration: 5.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <ProductPackagingIllustration
            packagingStyle={product.packagingStyle}
            primaryHex={product.primaryHex}
            creamFillHex={product.creamFillHex}
            productName={product.name}
            labelTopLine={product.labelTopLine}
            labelBottomLine={product.labelBottomLine}
            botanicalTag={product.botanicalTag}
            cutoutAssetPath={product.cutoutAssetPath}
            showSplash={showSplash}
            size={compact ? "md" : "lg"}
          />
        </motion.div>
      </motion.div>

      {/* Selo flutuante circular estilo vídeo de referência (ex: 190G PURO) */}
      {!compact && (
        <motion.div
          aria-hidden="true"
          animate={{ y: [0, -6, 0], rotate: [-6, -2, -6] }}
          transition={{ duration: 4.4, repeat: Infinity, ease: "easeInOut" }}
          className={`pointer-events-none absolute left-2 top-1/3 z-30 hidden rounded-2xl border px-3.5 py-2 text-center shadow-floating backdrop-blur-xl sm:block ${
            stageTone === "on-dark"
              ? "border-white/30 bg-white/15 text-white"
              : "border-cultivida-forest/15 bg-white/95 text-cultivida-forest"
          }`}
        >
          <span className="block font-display text-sm font-extrabold leading-none tracking-tight">
            {specCallout}
          </span>
          <span className="mt-0.5 block text-[9px] font-bold uppercase tracking-widest opacity-80">
            0% AÇÚCAR
          </span>
        </motion.div>
      )}

      {/* Camada Z-30: Elementos Flutuantes */}
      <motion.div
        aria-hidden="true"
        style={{ x: orbitOffsetX, y: orbitOffsetY }}
        className="pointer-events-none absolute inset-0 z-30"
      >
        {product.floatingElements.map((item, idx) => (
          <div
            key={`${product.slug}_${item.id}`}
            className={`absolute ${POSITION_CLASSES[item.position]}`}
          >
            <FloatingBotanicalToken item={item} stageTone={stageTone} index={idx} />
          </div>
        ))}
      </motion.div>
    </div>
  );
}
