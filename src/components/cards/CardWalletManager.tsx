"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
} from "lucide-react";
import { useMercadoPagoTokenizer } from "@/hooks/useMercadoPagoTokenizer";
import { useToast } from "@/hooks/useToast";
import {
  formatCpfOrCnpj,
  parseAndValidateDocument,
  stripNonDigits,
} from "@/lib/validators/cpf-cnpj";
import {
  detectCardBrand,
  formatCardNumberUI,
  isValidCardExpiry,
  isValidLuhn,
} from "@/lib/validators/luhn";
import { InteractiveCreditCard3D } from "./InteractiveCreditCard3D";

export interface SavedCardItem {
  id: string;
  mpCardId: string;
  paymentMethodId: string;
  issuerId: string | null;
  brand: string;
  last4: string;
  firstSix: string | null;
  expMonth: number;
  expYear: number;
  cardholderName: string;
  isDefault: boolean;
  createdAt: string;
}

export function CardWalletManager() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { tokenizeNewCard, isSandboxPlaceholderKey } = useMercadoPagoTokenizer();

  const [showAddForm, setShowAddForm] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [expMonth, setExpMonth] = useState("");
  const [expYear, setExpYear] = useState("");
  const [cvv, setCvv] = useState("");
  const [holderDocument, setHolderDocument] = useState("");
  const [isDefault, setIsDefault] = useState(true);
  const [isCvvFocused, setIsCvvFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);

  const cardsQuery = useQuery<{ cards: SavedCardItem[] }>({
    queryKey: ["cultivida-saved-cards"],
    queryFn: async () => {
      const res = await fetch("/api/account/cards", { credentials: "include" });
      if (!res.ok) {
        throw new Error("Falha ao carregar carteira de cartões.");
      }
      return (await res.json()) as { cards: SavedCardItem[] };
    },
  });

  const brand = detectCardBrand(cardNumber);

  const resetForm = () => {
    setCardNumber("");
    setCardholderName("");
    setExpMonth("");
    setExpYear("");
    setCvv("");
    setHolderDocument("");
    setIsCvvFocused(false);
  };

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    const monthNum = Number(expMonth);
    const yearNum = Number(expYear.length === 2 ? `20${expYear}` : expYear);
    const docCheck = parseAndValidateDocument(holderDocument);

    if (!isValidLuhn(cardNumber)) {
      notify({
        title: "Número do cartão inválido",
        description: "Verifique os dígitos do cartão (validação de Luhn).",
        tone: "error",
      });
      return;
    }

    if (!isValidCardExpiry(monthNum, yearNum)) {
      notify({
        title: "Validade inválida ou expirada",
        description: "Informe mês (01-12) e ano válidos.",
        tone: "error",
      });
      return;
    }

    if (!docCheck.valid || !docCheck.type) {
      notify({
        title: "CPF/CNPJ do titular inválido",
        description: "Informe um CPF ou CNPJ válido para tokenização no Mercado Pago.",
        tone: "error",
      });
      return;
    }

    setSubmitting(true);
    try {
      // 1. Tokenização 100% no cliente (PAN e CVV nunca são enviados ao nosso backend)
      const tokenized = await tokenizeNewCard({
        cardNumber,
        cardholderName,
        expMonth: monthNum,
        expYear: yearNum,
        securityCode: cvv,
        identificationType: docCheck.type,
        identificationNumber: docCheck.digits,
      });

      // 2. Envia exclusivamente o token opaco + metadados seguros para a API CultiVida
      const res = await fetch("/api/account/cards", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: tokenized.token,
          paymentMethodId: tokenized.paymentMethodId,
          cardholderName: tokenized.cardholderName,
          last4: tokenized.last4,
          firstSix: tokenized.firstSix,
          expMonth: tokenized.expMonth,
          expYear: tokenized.expYear,
          isDefault,
        }),
      });

      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? "Não foi possível salvar o cartão tokenizado.");
      }

      resetForm();
      setShowAddForm(false);
      await queryClient.invalidateQueries({ queryKey: ["cultivida-saved-cards"] });
      notify({
        title: "Cartão tokenizado e salvo!",
        description: `Final ${tokenized.last4} vinculado com segurança via Mercado Pago.`,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Falha ao adicionar cartão",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSetDefault = async (cardId: string) => {
    setBusyCardId(cardId);
    try {
      const res = await fetch(`/api/account/cards/${cardId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDefault: true }),
      });
      if (!res.ok) throw new Error("Erro ao definir cartão padrão.");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-saved-cards"] });
      notify({ title: "Cartão padrão atualizado", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setBusyCardId(null);
    }
  };

  const handleRemoveCard = async (cardId: string) => {
    setBusyCardId(cardId);
    try {
      const res = await fetch(`/api/account/cards/${cardId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Erro ao remover cartão.");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-saved-cards"] });
      notify({ title: "Cartão removido da carteira", tone: "info" });
    } catch (err) {
      notify({
        title: "Erro ao remover",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setBusyCardId(null);
    }
  };

  const cards = cardsQuery.data?.cards ?? [];

  return (
    <div className="space-y-8">
      {/* Cabeçalho + Aviso PCI-DSS */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cultivida-botanical">
            <ShieldCheck className="h-4 w-4" />
            <span>Cofre Tokenizado Mercado Pago • PCI-DSS Zero-PAN</span>
          </div>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-cultivida-forest">
            Carteira de Cartões
          </h2>
          <p className="mt-1 text-xs text-cultivida-forest/70">
            O número completo do cartão e o CVV nunca tocam os servidores da Cultivida: apenas o token criptográfico seguro é armazenado. Até 3x sem juros.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {["Visa", "Mastercard", "Elo", "Amex", "Diners", "Hipercard", "Aura", "Discover"].map(
              (b) => (
                <span
                  key={b}
                  className="rounded-md border border-cultivida-forest/15 bg-cultivida-linen px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cultivida-forest/80"
                >
                  {b}
                </span>
              ),
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-cultivida-botanical px-6 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-cultivida-forest"
        >
          <Plus className="h-4 w-4" />
          <span>{showAddForm ? "Cancelar" : "Novo Cartão"}</span>
        </button>
      </div>

      {/* Formulário com Cartão 3D Interativo */}
      {showAddForm && (
        <div className="grid items-center gap-8 rounded-3xl border border-cultivida-forest/15 bg-white p-6 shadow-card lg:grid-cols-12 sm:p-8">
          <div className="lg:col-span-5">
            <InteractiveCreditCard3D
              cardNumber={cardNumber}
              cardholderName={cardholderName}
              expMonth={expMonth}
              expYear={expYear}
              cvv={cvv}
              isFlipped={isCvvFocused}
            />
            <p className="mt-4 text-center text-[11px] font-medium text-cultivida-forest/60">
              Clique no campo CVV para girar o cartão e conferir o verso.
            </p>
            {isSandboxPlaceholderKey && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-center text-[11px] font-semibold text-amber-900">
                Modo Sandbox Local ativo: configure <code>NEXT_PUBLIC_MP_PUBLIC_KEY</code> no <code>.env</code> para conectar direto à nuvem Mercado Pago.
              </p>
            )}
          </div>

          <form onSubmit={handleSaveCard} className="space-y-4 lg:col-span-7">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                Número do Cartão
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="cc-number"
                required
                value={formatCardNumberUI(cardNumber)}
                onFocus={() => setIsCvvFocused(false)}
                onChange={(e) => setCardNumber(stripNonDigits(e.target.value).slice(0, brand.maxDigits))}
                placeholder="0000 0000 0000 0000"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 font-mono text-sm font-bold tabular-nums text-cultivida-forest focus:border-cultivida-botanical focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  Nome Impresso no Cartão
                </label>
                <input
                  type="text"
                  autoComplete="cc-name"
                  required
                  value={cardholderName}
                  onFocus={() => setIsCvvFocused(false)}
                  onChange={(e) => setCardholderName(e.target.value.toUpperCase())}
                  placeholder="MARIA A SILVA"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-sm font-semibold uppercase text-cultivida-forest focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  CPF ou CNPJ do Titular
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  required
                  value={formatCpfOrCnpj(holderDocument)}
                  onFocus={() => setIsCvvFocused(false)}
                  onChange={(e) => setHolderDocument(stripNonDigits(e.target.value).slice(0, 14))}
                  placeholder="000.000.000-00"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-sm font-semibold tabular-nums text-cultivida-forest focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  Mês (MM)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-exp-month"
                  required
                  maxLength={2}
                  value={expMonth}
                  onFocus={() => setIsCvvFocused(false)}
                  onChange={(e) => setExpMonth(stripNonDigits(e.target.value).slice(0, 2))}
                  placeholder="08"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-center font-mono text-sm font-bold tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  Ano (AAAA)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-exp-year"
                  required
                  maxLength={4}
                  value={expYear}
                  onFocus={() => setIsCvvFocused(false)}
                  onChange={(e) => setExpYear(stripNonDigits(e.target.value).slice(0, 4))}
                  placeholder="2030"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-center font-mono text-sm font-bold tabular-nums focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
                  CVV ({brand.cvvLength} díg.)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  required
                  maxLength={brand.cvvLength}
                  value={cvv}
                  onFocus={() => setIsCvvFocused(true)}
                  onBlur={() => setIsCvvFocused(false)}
                  onChange={(e) => setCvv(stripNonDigits(e.target.value).slice(0, brand.cvvLength))}
                  placeholder="•••"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-center font-mono text-sm font-bold focus:border-cultivida-botanical focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 pt-1 text-xs font-semibold text-cultivida-forest">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="h-4 w-4 rounded accent-cultivida-botanical"
              />
              <span>Definir como meu cartão principal para compras rápidas</span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-cultivida-forest px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-botanical disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Tokenizando com Mercado Pago...</span>
                </>
              ) : (
                <>
                  <Lock className="h-4 w-4" />
                  <span>Tokenizar e Salvar na Carteira</span>
                </>
              )}
            </button>
          </form>
        </div>
      )}

      {/* Lista de Cartões Salvos */}
      {cardsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-40 animate-pulse rounded-3xl bg-white" />
          ))}
        </div>
      ) : cards.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-cultivida-forest/20 bg-white/70 p-10 text-center">
          <CreditCard className="mx-auto h-10 w-10 text-cultivida-botanical" />
          <h3 className="mt-3 font-display text-lg font-extrabold text-cultivida-forest">
            Nenhum cartão salvo ainda
          </h3>
          <p className="mx-auto mt-1 max-w-md text-xs text-cultivida-forest/65">
            Adicione um cartão tokenizado pelo Mercado Pago para finalizar futuros pedidos informando apenas o CVV.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {cards.map((card) => (
            <div
              key={card.id}
              className={`flex flex-col justify-between rounded-3xl border p-6 shadow-card transition ${
                card.isDefault
                  ? "border-cultivida-botanical bg-cultivida-forest text-white"
                  : "border-cultivida-forest/12 bg-white text-cultivida-forest"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span
                    className={`inline-block rounded-lg px-2.5 py-1 font-display text-xs font-extrabold uppercase ${
                      card.isDefault
                        ? "bg-white/15 text-emerald-300"
                        : "bg-cultivida-linen text-cultivida-forest"
                    }`}
                  >
                    {card.brand}
                  </span>
                  <p className="mt-3 font-mono text-lg font-extrabold tracking-widest tabular-nums">
                    •••• •••• •••• {card.last4}
                  </p>
                </div>

                {card.isDefault && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-extrabold text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Padrão
                  </span>
                )}
              </div>

              <div className="mt-5 flex items-end justify-between border-t border-current/10 pt-4 text-xs">
                <div>
                  <p className="font-bold uppercase">{card.cardholderName}</p>
                  <p className="mt-0.5 opacity-70 tabular-nums">
                    Validade {String(card.expMonth).padStart(2, "0")}/{card.expYear}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {!card.isDefault && (
                    <button
                      type="button"
                      disabled={busyCardId === card.id}
                      onClick={() => handleSetDefault(card.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-cultivida-forest/20 px-3 py-1.5 text-[11px] font-bold hover:border-cultivida-botanical hover:text-cultivida-botanical"
                    >
                      <Star className="h-3.5 w-3.5" />
                      <span>Tornar Padrão</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busyCardId === card.id}
                    onClick={() => handleRemoveCard(card.id)}
                    aria-label={`Remover cartão final ${card.last4}`}
                    className={`rounded-full p-2 transition ${
                      card.isDefault
                        ? "text-white/70 hover:bg-white/10 hover:text-red-300"
                        : "text-cultivida-forest/55 hover:bg-red-50 hover:text-red-600"
                    }`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
