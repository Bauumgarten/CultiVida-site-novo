"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Truck,
  X,
} from "lucide-react";
import { useCart } from "@/hooks/useCart";
import { calculatePixPriceCents } from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/service";
import { ProductPackagingIllustration } from "@/components/home/ProductPackagingIllustration";

export function CartDrawer() {
  const {
    items,
    isDrawerOpen,
    subtotalInCents,
    freeShippingProgressPct,
    remainingForFreeShippingInCents,
    closeDrawer,
    updateQuantity,
    removeItem,
  } = useCart();

  const pixSubtotalCents = calculatePixPriceCents(subtotalInCents);

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <div className="fixed inset-0 z-[80] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
            className="fixed inset-0 bg-cultivida-forest/55 backdrop-blur-sm"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Carrinho Cultivida"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#F7F3EB] shadow-floating"
          >
            <div className="flex items-center justify-between border-b border-cultivida-forest/10 bg-white px-6 py-5">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#1F5C38]" />
                <h2 className="font-display text-lg font-extrabold tracking-tight text-cultivida-forest">
                  SEU CARRINHO CULTIVIDA
                </h2>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Fechar carrinho"
                className="rounded-full p-2 text-cultivida-forest/70 transition hover:bg-[#F7F3EB] hover:text-cultivida-forest"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Regra Transparente de Frete Grátis */}
            <div className="border-b border-cultivida-forest/10 bg-emerald-900/10 px-6 py-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-cultivida-forest">
                <Truck className="h-4 w-4 shrink-0 text-[#1F5C38]" />
                {remainingForFreeShippingInCents === 0 ? (
                  <span>
                    Você atingiu <strong>Frete Grátis Sul/Sudeste</strong>! (Sul grátis já a partir de R$ 149).
                  </span>
                ) : (
                  <span>
                    Faltam{" "}
                    <strong className="tabular-nums text-[#1F5C38]">
                      {formatBRL(remainingForFreeShippingInCents)}
                    </strong>{" "}
                    para Frete Grátis Sudeste/CO (no Sul é grátis a partir de <strong>R$ 149</strong>).
                  </span>
                )}
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white">
                <div
                  className="h-full rounded-full bg-[#1F5C38] transition-all duration-500"
                  style={{ width: `${freeShippingProgressPct}%` }}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-white shadow-card">
                    <Sparkles className="h-7 w-7 text-[#1F5C38]" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-cultivida-forest">
                    Seu carrinho está vazio
                  </h3>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-cultivida-forest/70">
                    Conheça nossos cremes de castanhas sem glúten, sem lactose e sem conservantes feitos em Garibaldi/RS.
                  </p>
                  <Link
                    href="/produtos"
                    onClick={closeDrawer}
                    className="mt-6 rounded-full bg-[#1F5C38] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-cultivida-forest"
                  >
                    Ver Nossos Produtos
                  </Link>
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {items.map((item) => (
                    <li
                      key={item.variantId}
                      className="flex items-center gap-3.5 rounded-2xl border border-cultivida-forest/10 bg-white p-3.5 shadow-sm"
                    >
                      <ProductPackagingIllustration
                        primaryHex={item.primaryHex}
                        productName={item.productName}
                        size="sm"
                      />

                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#1F5C38]">
                          {item.categoryName}
                        </span>
                        <h4 className="truncate text-sm font-bold text-cultivida-forest">
                          {item.productName}
                        </h4>
                        <p className="text-xs text-cultivida-forest/65">{item.variantLabel}</p>

                        <div className="mt-2.5 flex items-center justify-between">
                          <div className="inline-flex items-center rounded-full border border-cultivida-forest/15 bg-[#F7F3EB]">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                              aria-label="Diminuir quantidade"
                              className="p-1.5 text-cultivida-forest/80 hover:text-cultivida-forest"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                              aria-label="Aumentar quantidade"
                              className="p-1.5 text-cultivida-forest/80 hover:text-cultivida-forest"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-extrabold tabular-nums text-cultivida-forest">
                              {formatBRL(item.unitPriceInCents * item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeItem(item.variantId)}
                              aria-label={`Remover ${item.productName}`}
                              className="text-cultivida-forest/45 transition hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-cultivida-forest/10 bg-white p-6">
                <div className="flex items-center justify-between text-xs text-cultivida-forest/70">
                  <span>Cartão (até 3x sem juros) / Boleto</span>
                  <span className="font-bold tabular-nums text-cultivida-forest">
                    {formatBRL(subtotalInCents)}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1F5C38]">
                    <QrCode className="h-4 w-4" />
                    No Pix com 3% OFF
                  </span>
                  <span className="text-base font-extrabold tabular-nums text-[#1F5C38]">
                    {formatBRL(pixSubtotalCents)}
                  </span>
                </div>

                <Link
                  href="/checkout"
                  onClick={closeDrawer}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#1F5C38] px-6 py-4 text-sm font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-forest"
                >
                  <span>Ir para o Checkout</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>

                <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-cultivida-forest/65">
                  <ShieldCheck className="h-4 w-4 text-[#1F5C38]" />
                  <span>Pix • Boleto • Cartões até 3x sem juros</span>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
