"use client";

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Lock, ShieldCheck, Wifi } from "lucide-react";
import { detectCardBrand, formatCardNumberUI, isValidLuhn } from "@/lib/validators/luhn";

interface InteractiveCreditCard3DProps {
  cardNumber: string;
  cardholderName: string;
  expMonth: string;
  expYear: string;
  cvv: string;
  isFlipped: boolean;
}

/**
 * Cartão de crédito interativo 3D com rotação suave frente/verso ao digitar o CVV,
 * detecção automática de bandeira e indicador visual de validação Luhn.
 */
export function InteractiveCreditCard3D({
  cardNumber,
  cardholderName,
  expMonth,
  expYear,
  cvv,
  isFlipped,
}: InteractiveCreditCard3DProps) {
  const brand = detectCardBrand(cardNumber);
  const formattedNumber = formatCardNumberUI(cardNumber);
  const luhnOk = isValidLuhn(cardNumber);

  const displayPlaceholder =
    brand.id === "amex" ? "•••• •••••• •••••" : "•••• •••• •••• ••••";
  const displayMonth = expMonth ? expMonth.padStart(2, "0") : "MM";
  const displayYear = expYear ? expYear.slice(-2).padStart(2, "0") : "AA";

  return (
    <div className="perspective-1000 mx-auto w-full max-w-[380px] select-none">
      <motion.div
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="preserve-3d relative h-56 w-full"
      >
        {/* FRENTE DO CARTÃO */}
        <div
          className="backface-hidden absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl border border-white/20 p-6 text-white shadow-floating"
          style={{
            background: `linear-gradient(135deg, ${brand.accentHex} 0%, #111C16 90%)`,
          }}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10 blur-2xl"
          />

          <div className="relative z-10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {/* Chip EMV */}
              <div className="flex h-9 w-12 items-center justify-center rounded-lg border border-amber-200/50 bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 shadow-inner">
                <div className="h-5 w-8 rounded border border-amber-900/30" />
              </div>
              <Wifi className="h-4 w-4 rotate-90 text-white/75" />
            </div>

            <div className="flex items-center gap-2">
              {luhnOk && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-200">
                  <CheckCircle2 className="h-3 w-3" />
                  Luhn OK
                </span>
              )}
              <span className="rounded-lg bg-white/15 px-2.5 py-1 font-display text-xs font-extrabold uppercase tracking-wider">
                {brand.label}
              </span>
            </div>
          </div>

          {/* Número Formatado */}
          <div className="relative z-10 my-2">
            <p className="font-mono text-xl font-bold tracking-[0.16em] tabular-nums text-white sm:text-2xl">
              {formattedNumber || displayPlaceholder}
            </p>
          </div>

          {/* Titular & Validade */}
          <div className="relative z-10 flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="block text-[9px] font-bold uppercase tracking-widest text-white/60">
                Titular do Cartão
              </span>
              <p className="truncate text-xs font-extrabold uppercase tracking-wider sm:text-sm">
                {cardholderName.trim() || "NOME COMO NO CARTÃO"}
              </p>
            </div>

            <div className="text-right">
              <span className="block text-[9px] font-bold uppercase tracking-widest text-white/60">
                Validade
              </span>
              <p className="font-mono text-xs font-extrabold tabular-nums sm:text-sm">
                {displayMonth}/{displayYear}
              </p>
            </div>
          </div>
        </div>

        {/* VERSO DO CARTÃO (CVV) */}
        <div
          className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between overflow-hidden rounded-3xl border border-white/20 py-5 text-white shadow-floating"
          style={{
            background: `linear-gradient(135deg, #111C16 0%, ${brand.accentHex} 100%)`,
          }}
        >
          {/* Tarja magnética */}
          <div className="mt-1 h-11 w-full bg-black/85" />

          {/* Faixa de assinatura + CVV */}
          <div className="px-6">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-white/70">
              <span>Código de Segurança ({brand.cvvLength} dígitos)</span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <Lock className="h-3 w-3" />
                Nunca salvo no servidor
              </span>
            </div>
            <div className="mt-1.5 flex h-10 items-center justify-end rounded-xl bg-cultivida-linen px-4">
              <span className="font-mono text-base font-extrabold tracking-widest tabular-nums text-cultivida-forest">
                {cvv ? "•".repeat(cvv.length) : "•".repeat(brand.cvvLength)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between px-6 text-[10px] text-white/75">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              Tokenização Oficial Mercado Pago
            </span>
            <span className="font-display font-bold uppercase">{brand.label}</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
