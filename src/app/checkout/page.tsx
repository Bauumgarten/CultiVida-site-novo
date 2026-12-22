"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Tag,
  Truck,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { InteractiveCreditCard3D } from "@/components/cards/InteractiveCreditCard3D";
import type { SavedCardItem } from "@/components/cards/CardWalletManager";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useCart } from "@/hooks/useCart";
import { useMercadoPagoTokenizer } from "@/hooks/useMercadoPagoTokenizer";
import { useToast } from "@/hooks/useToast";
import { formatBRL } from "@/lib/catalog/service";
import type { AuthoritativeOrderBreakdown } from "@/lib/checkout/pricing";
import {
  formatCep,
  formatCpfOrCnpj,
  parseAndValidateDocument,
  stripNonDigits,
} from "@/lib/validators/cpf-cnpj";
import {
  ALL_DISPLAY_CARD_BRANDS,
  detectCardBrand,
  formatCardNumberUI,
  isValidCardExpiry,
  isValidLuhn,
} from "@/lib/validators/luhn";

interface AddressItem {
  id: string;
  label: string;
  recipientName: string;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  neighborhood: string;
  city: string;
  state: string;
  isDefaultShipping: boolean;
}

interface CompletedCheckoutOrder {
  order: {
    id: string;
    orderNumber: string;
    status: string;
    pixDiscountInCents?: number;
    totalInCents: number;
  };
  payment: {
    id: string;
    mpPaymentId: string;
    method: "PIX" | "CREDIT_CARD" | "BOLETO";
    status: string;
    installments: number;
    pix: {
      qrCode: string | null;
      qrCodeBase64: string | null;
      ticketUrl: string | null;
      expiresAt: string | null;
    } | null;
    boleto: {
      barcode: string | null;
      digitableLine: string | null;
      pdfUrl: string | null;
      expiresAt: string | null;
    } | null;
  };
}

function generateIdempotencyKey(): string {
  if (typeof window !== "undefined" && window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `idem_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
}

function resolveQrImageDataUri(base64: string): string {
  if (base64.startsWith("PHN2Zy")) {
    return `data:image/svg+xml;base64,${base64}`;
  }
  return `data:image/png;base64,${base64}`;
}

export default function CheckoutPage() {
  const queryClient = useQueryClient();
  const { authenticated, isLoading: authLoading } = useAuthSession();
  const { items, isHydrated, clearCart } = useCart();
  const { tokenizeNewCard, tokenizeSavedCardWithCvv } = useMercadoPagoTokenizer();
  const { notify } = useToast();

  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState("");

  // Pix inicia selecionado para evidenciar 3% OFF oficial Cultivida
  const [paymentMethod, setPaymentMethod] = useState<"PIX" | "CREDIT_CARD" | "BOLETO">("PIX");
  const [cardSource, setCardSource] = useState<"saved" | "new">("new");
  const [selectedSavedCardId, setSelectedSavedCardId] = useState<string>("");
  const [savedCardCvv, setSavedCardCvv] = useState("");
  const [installments, setInstallments] = useState<number>(1);
  const [saveCardToWallet, setSaveCardToWallet] = useState(true);

  const [cardNumber, setCardNumber] = useState("");
  const [cardholderName, setCardholderName] = useState("");
  const [holderDocument, setHolderDocument] = useState("");
  const [expMonth, setExpMonth] = useState("");
  const [expYear, setExpYear] = useState("");
  const [cvv, setCvv] = useState("");
  const [isCvvFocused, setIsCvvFocused] = useState(false);

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());
  const [processing, setProcessing] = useState(false);
  const [completedResult, setCompletedResult] = useState<CompletedCheckoutOrder | null>(null);

  const addressesQuery = useQuery<{ addresses: AddressItem[] }>({
    queryKey: ["cultivida-addresses"],
    enabled: authenticated,
    queryFn: async () => {
      const res = await fetch("/api/account/addresses", { credentials: "include" });
      if (!res.ok) return { addresses: [] };
      return (await res.json()) as { addresses: AddressItem[] };
    },
  });

  const savedCardsQuery = useQuery<{ cards: SavedCardItem[] }>({
    queryKey: ["cultivida-saved-cards"],
    enabled: authenticated,
    queryFn: async () => {
      const res = await fetch("/api/account/cards", { credentials: "include" });
      if (!res.ok) return { cards: [] };
      return (await res.json()) as { cards: SavedCardItem[] };
    },
  });

  useEffect(() => {
    const addrs = addressesQuery.data?.addresses ?? [];
    if (!selectedAddressId && addrs.length > 0) {
      const def = addrs.find((a) => a.isDefaultShipping) ?? addrs[0]!;
      setSelectedAddressId(def.id);
    }
  }, [addressesQuery.data, selectedAddressId]);

  useEffect(() => {
    const cards = savedCardsQuery.data?.cards ?? [];
    if (cards.length > 0 && !selectedSavedCardId) {
      const def = cards.find((c) => c.isDefault) ?? cards[0]!;
      setSelectedSavedCardId(def.id);
      setCardSource("saved");
    }
  }, [savedCardsQuery.data, selectedSavedCardId]);

  const selectedAddress = useMemo(
    () => (addressesQuery.data?.addresses ?? []).find((a) => a.id === selectedAddressId) ?? null,
    [addressesQuery.data, selectedAddressId]
  );

  const quoteQuery = useQuery<{ quote: AuthoritativeOrderBreakdown }>({
    queryKey: [
      "cultivida-checkout-quote",
      items.map((i) => `${i.variantId}:${i.quantity}`).join(","),
      selectedAddress?.cep ?? "",
      appliedCoupon,
      paymentMethod,
    ],
    enabled: isHydrated && items.length > 0,
    queryFn: async () => {
      const res = await fetch("/api/checkout/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          cep: selectedAddress?.cep,
          couponCode: appliedCoupon || undefined,
          paymentChannel: paymentMethod,
        }),
      });
      const data = (await res.json()) as {
        quote?: AuthoritativeOrderBreakdown;
        error?: string;
      };
      if (!res.ok || !data.quote) {
        throw new Error(data.error ?? "Erro ao calcular resumo do pedido.");
      }
      return { quote: data.quote };
    },
  });

  const pendingPolling = useQuery({
    queryKey: ["cultivida-order-status", completedResult?.order.id],
    enabled:
      Boolean(completedResult?.order.id) &&
      completedResult?.payment.method === "PIX" &&
      completedResult?.order.status === "PENDING_PAYMENT",
    refetchInterval: 5000,
    queryFn: async () => {
      const res = await fetch(`/api/checkout/status/${completedResult!.order.id}`, {
        credentials: "include",
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { order?: { status: string } };
      if (data.order?.status === "PAID") {
        setCompletedResult((prev) =>
          prev
            ? {
                ...prev,
                order: { ...prev.order, status: "PAID" },
                payment: { ...prev.payment, status: "APPROVED" },
              }
            : null
        );
        notify({
          title: "Pagamento Pix confirmado!",
          description: "Seu pedido Cultivida já entrou em separação em Garibaldi/RS.",
          tone: "success",
        });
      }
      return data;
    },
  });
  void pendingPolling;

  useEffect(() => {
    setIdempotencyKey(generateIdempotencyKey());
  }, [items, selectedAddressId, appliedCoupon, paymentMethod, installments]);

  const brand = detectCardBrand(cardNumber);
  const quote = quoteQuery.data?.quote ?? null;

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!authenticated) {
      notify({
        title: "Entre ou crie sua conta",
        description: "Autentique-se para finalizar o pedido com segurança.",
        tone: "info",
      });
      return;
    }

    if (!selectedAddressId) {
      notify({
        title: "Selecione o endereço de entrega",
        tone: "error",
      });
      return;
    }

    setProcessing(true);
    try {
      let cardPaymentPayload: Record<string, unknown> | undefined;

      if (paymentMethod === "CREDIT_CARD") {
        if (cardSource === "saved") {
          const savedCard = (savedCardsQuery.data?.cards ?? []).find(
            (c) => c.id === selectedSavedCardId
          );
          if (!savedCard) throw new Error("Selecione um cartão salvo válido.");

          const tokenizedSaved = await tokenizeSavedCardWithCvv({
            mpCardId: savedCard.mpCardId,
            securityCode: savedCardCvv,
            paymentMethodId: savedCard.paymentMethodId,
            last4: savedCard.last4,
            expMonth: savedCard.expMonth,
            expYear: savedCard.expYear,
            cardholderName: savedCard.cardholderName,
          });

          cardPaymentPayload = {
            token: tokenizedSaved.token,
            paymentMethodId: tokenizedSaved.paymentMethodId,
            issuerId: savedCard.issuerId ?? undefined,
            installments,
            savedCardId: savedCard.id,
            saveCardToWallet: false,
            last4: savedCard.last4,
          };
        } else {
          const monthNum = Number(expMonth);
          const yearNum = Number(expYear.length === 2 ? `20${expYear}` : expYear);
          const docInfo = parseAndValidateDocument(holderDocument);

          if (!isValidLuhn(cardNumber)) {
            throw new Error("Número do cartão inválido (verificação de Luhn).");
          }
          if (!isValidCardExpiry(monthNum, yearNum)) {
            throw new Error("Validade do cartão inválida ou expirada.");
          }
          if (!docInfo.valid || !docInfo.type) {
            throw new Error("Informe um CPF ou CNPJ válido do titular.");
          }

          const tokenizedNew = await tokenizeNewCard({
            cardNumber,
            cardholderName,
            expMonth: monthNum,
            expYear: yearNum,
            securityCode: cvv,
            identificationType: docInfo.type,
            identificationNumber: docInfo.digits,
          });

          cardPaymentPayload = {
            token: tokenizedNew.token,
            paymentMethodId: tokenizedNew.paymentMethodId,
            installments,
            saveCardToWallet,
            cardholderName: tokenizedNew.cardholderName,
            last4: tokenizedNew.last4,
            expMonth: tokenizedNew.expMonth,
            expYear: tokenizedNew.expYear,
          };
        }
      }

      const res = await fetch("/api/checkout/create", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({
          items: items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
          addressId: selectedAddressId,
          couponCode: appliedCoupon || undefined,
          paymentMethod,
          ...(cardPaymentPayload ? { cardPayment: cardPaymentPayload } : {}),
        }),
      });

      const data = (await res.json()) as CompletedCheckoutOrder & {
        message?: string;
        error?: string;
      };

      if (!res.ok) {
        setIdempotencyKey(generateIdempotencyKey());
        throw new Error(data.error ?? "Não foi possível concluir o pagamento.");
      }

      setCompletedResult({
        order: data.order,
        payment: data.payment,
      });
      clearCart();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["cultivida-orders"] }),
        queryClient.invalidateQueries({ queryKey: ["cultivida-saved-cards"] }),
        queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] }),
      ]);

      notify({
        title: data.message ?? "Pedido confirmado!",
        description: `Pedido #${data.order.orderNumber}`,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Atenção no checkout",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  if (completedResult) {
    const isPixPending =
      completedResult.payment.method === "PIX" &&
      completedResult.order.status === "PENDING_PAYMENT";
    const isBoletoPending =
      completedResult.payment.method === "BOLETO" &&
      completedResult.order.status === "PENDING_PAYMENT";

    return (
      <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
        <SiteHeader />
        <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-12">
          <div className="overflow-hidden rounded-[2.25rem] border border-cultivida-forest/10 bg-white p-8 text-center shadow-floating sm:p-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-emerald-100 text-[#1F5C38]">
              {isPixPending ? (
                <QrCode className="h-8 w-8" />
              ) : isBoletoPending ? (
                <Barcode className="h-8 w-8" />
              ) : (
                <CheckCircle2 className="h-8 w-8" />
              )}
            </div>

            <span className="mt-4 inline-block rounded-full bg-[#F7F3EB] px-4 py-1 font-mono text-xs font-extrabold text-[#1F5C38]">
              Pedido #{completedResult.order.orderNumber}
            </span>

            <h1 className="mt-3 font-display text-2xl font-extrabold uppercase text-cultivida-forest sm:text-3xl">
              {isPixPending
                ? "PAGAMENTO PIX COM 3% OFF"
                : isBoletoPending
                ? "BOLETO REGISTRADO EMITIDO"
                : "PEDIDO CULTIVIDA CONFIRMADO!"}
            </h1>

            <p className="mt-2 text-sm text-cultivida-forest/75">
              Total final:{" "}
              <strong className="tabular-nums text-cultivida-forest">
                {formatBRL(completedResult.order.totalInCents)}
              </strong>
            </p>

            {isPixPending && completedResult.payment.pix && (
              <div className="mt-6 rounded-3xl border border-cultivida-forest/10 bg-[#F7F3EB] p-6">
                {completedResult.payment.pix.qrCodeBase64 && (
                  <img
                    src={resolveQrImageDataUri(completedResult.payment.pix.qrCodeBase64)}
                    alt="QR Code Pix Cultivida"
                    className="mx-auto h-52 w-52 rounded-2xl border border-cultivida-forest/10 bg-white p-3 shadow-sm"
                  />
                )}

                {completedResult.payment.pix.qrCode && (
                  <div className="mt-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-cultivida-forest/70">
                      Pix Copia e Cola
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={completedResult.payment.pix.qrCode}
                        className="w-full truncate rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2.5 font-mono text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            completedResult.payment.pix!.qrCode!
                          );
                          notify({ title: "Pix Copia e Cola copiado!", tone: "success" });
                        }}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#1F5C38] px-4 py-2.5 text-xs font-extrabold text-white"
                      >
                        <Copy className="h-4 w-4" />
                        <span>Copiar</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {isBoletoPending && completedResult.payment.boleto && (
              <div className="mt-6 rounded-3xl border border-cultivida-forest/10 bg-[#F7F3EB] p-6 text-left text-xs">
                <p className="font-bold uppercase text-cultivida-forest/70">
                  Linha Digitável do Boleto
                </p>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={completedResult.payment.boleto.digitableLine ?? ""}
                    className="w-full rounded-xl border bg-white px-3 py-2.5 font-mono text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (completedResult.payment.boleto?.digitableLine) {
                        void navigator.clipboard.writeText(
                          completedResult.payment.boleto.digitableLine
                        );
                        notify({ title: "Linha digitável copiada!", tone: "success" });
                      }
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1F5C38] px-4 py-2.5 font-extrabold text-white"
                  >
                    <Copy className="h-4 w-4" />
                    <span>Copiar</span>
                  </button>
                </div>

                {completedResult.payment.boleto.pdfUrl && (
                  <a
                    href={completedResult.payment.boleto.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center gap-1.5 font-extrabold text-[#1F5C38] underline"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Visualizar Boleto Impresso</span>
                  </a>
                )}
              </div>
            )}

            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href="/conta"
                className="rounded-full bg-[#1F5C38] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-cultivida-forest"
              >
                Acompanhar Pedido & Rastreio
              </Link>
              <Link
                href="/produtos"
                className="rounded-full border border-cultivida-forest/20 px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest"
              >
                Continuar Comprando
              </Link>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1F5C38]">
            <ShieldCheck className="h-4 w-4" />
            Checkout Transparente Cultivida • Estoque Atômico & PCI-DSS
          </span>
          <h1 className="mt-1 font-display text-2xl font-extrabold uppercase tracking-tight text-cultivida-forest sm:text-3xl">
            FINALIZAR COMPRA SEGURA
          </h1>
        </div>

        {isHydrated && items.length === 0 ? (
          <div className="rounded-3xl border border-cultivida-forest/10 bg-white p-12 text-center shadow-card">
            <h2 className="font-display text-xl font-extrabold text-cultivida-forest">
              Seu carrinho está vazio
            </h2>
            <Link
              href="/produtos"
              className="mt-6 inline-flex rounded-full bg-[#1F5C38] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white"
            >
              Ver Nossos Produtos
            </Link>
          </div>
        ) : (
          <form onSubmit={handleConfirmPayment} className="grid items-start gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              {/* 1. Endereço */}
              <div className="rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-cultivida-forest">
                    <MapPin className="h-5 w-5 text-[#1F5C38]" />
                    <span>1. Endereço de Entrega</span>
                  </h2>
                  {authenticated && (
                    <Link href="/conta" className="text-xs font-extrabold text-[#1F5C38] underline">
                      Gerenciar endereços
                    </Link>
                  )}
                </div>

                {!authLoading && !authenticated ? (
                  <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
                    <p className="font-bold">
                      Entre ou abra sua conta Cultivida para prosseguir com segurança:
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2.5">
                      <Link
                        href="/login?redirect=/checkout"
                        className="rounded-full bg-cultivida-forest px-5 py-2.5 font-extrabold text-white"
                      >
                        Entrar
                      </Link>
                      <Link
                        href="/cadastro"
                        className="rounded-full bg-[#1F5C38] px-5 py-2.5 font-extrabold text-white"
                      >
                        Abrir Conta
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {(addressesQuery.data?.addresses ?? []).map((addr) => {
                      const active = addr.id === selectedAddressId;
                      return (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => setSelectedAddressId(addr.id)}
                          className={`rounded-2xl border p-4 text-left text-xs transition ${
                            active
                              ? "border-[#1F5C38] bg-[#F7F3EB] ring-1 ring-[#1F5C38]"
                              : "border-cultivida-forest/15 hover:border-cultivida-forest/35"
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span>{addr.label}</span>
                            <span className="tabular-nums text-[#1F5C38]">
                              {formatCep(addr.cep)}
                            </span>
                          </div>
                          <p className="mt-1 text-cultivida-forest/75">
                            {addr.street}, {addr.number} • {addr.city}/{addr.state}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Meio de Pagamento: Pix (-3%), Cartão (3x sem juros - 8 bandeiras) ou Boleto */}
              <div className="rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card">
                <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-cultivida-forest">
                  <CreditCard className="h-5 w-5 text-[#1F5C38]" />
                  <span>2. Meio de Pagamento</span>
                </h2>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("PIX")}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-3.5 text-xs font-extrabold uppercase transition ${
                      paymentMethod === "PIX"
                        ? "border-[#1F5C38] bg-[#1F5C38] text-white"
                        : "border-cultivida-forest/15 bg-[#F7F3EB]/60 text-cultivida-forest"
                    }`}
                  >
                    <QrCode className="h-4 w-4" />
                    <span>PIX (-3% OFF)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("CREDIT_CARD")}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-3.5 text-xs font-extrabold uppercase transition ${
                      paymentMethod === "CREDIT_CARD"
                        ? "border-[#1F5C38] bg-[#1F5C38] text-white"
                        : "border-cultivida-forest/15 bg-[#F7F3EB]/60 text-cultivida-forest"
                    }`}
                  >
                    <CreditCard className="h-4 w-4" />
                    <span>Cartão (Até 3x)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("BOLETO")}
                    className={`flex flex-col items-center justify-center gap-1 rounded-2xl border p-3.5 text-xs font-extrabold uppercase transition ${
                      paymentMethod === "BOLETO"
                        ? "border-[#1F5C38] bg-[#1F5C38] text-white"
                        : "border-cultivida-forest/15 bg-[#F7F3EB]/60 text-cultivida-forest"
                    }`}
                  >
                    <Barcode className="h-4 w-4" />
                    <span>Boleto</span>
                  </button>
                </div>

                {paymentMethod === "PIX" && (
                  <div className="mt-6 rounded-2xl border border-emerald-700/20 bg-emerald-50/70 p-5 text-xs text-cultivida-forest">
                    <p className="font-extrabold text-[#1F5C38]">
                      Desconto automático de 3% calculado no servidor + aprovação imediata!
                    </p>
                    <p className="mt-1 text-cultivida-forest/80">
                      Geramos o QR Code dinâmico e código Copia e Cola com reserva atômica do seu lote artesanal.
                    </p>
                  </div>
                )}

                {paymentMethod === "BOLETO" && (
                  <div className="mt-6 rounded-2xl border border-cultivida-forest/15 bg-[#F7F3EB]/80 p-5 text-xs text-cultivida-forest">
                    <p className="font-extrabold">Boleto Bancário Registrado (Vencimento em 3 dias)</p>
                    <p className="mt-1 text-cultivida-forest/75">
                      Você poderá copiar a linha digitável imediatamente ou anexar o comprovante na área Minha Conta.
                    </p>
                  </div>
                )}

                {paymentMethod === "CREDIT_CARD" && (
                  <div className="mt-6 space-y-5">
                    {/* Bandeiras aceitas */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ALL_DISPLAY_CARD_BRANDS.map((b) => (
                        <span
                          key={b.id}
                          className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                            brand.id === b.id
                              ? "border-[#1F5C38] bg-[#1F5C38] text-white"
                              : "border-cultivida-forest/15 bg-[#F7F3EB] text-cultivida-forest/75"
                          }`}
                        >
                          {b.label}
                        </span>
                      ))}
                    </div>

                    {(savedCardsQuery.data?.cards ?? []).length > 0 && (
                      <div className="flex gap-2 rounded-2xl bg-[#F7F3EB] p-1.5">
                        <button
                          type="button"
                          onClick={() => setCardSource("saved")}
                          className={`flex-1 rounded-xl py-2 text-xs font-extrabold transition ${
                            cardSource === "saved" ? "bg-white shadow-sm" : "opacity-65"
                          }`}
                        >
                          Carteira Tokenizada
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardSource("new")}
                          className={`flex-1 rounded-xl py-2 text-xs font-extrabold transition ${
                            cardSource === "new" ? "bg-white shadow-sm" : "opacity-65"
                          }`}
                        >
                          Novo Cartão
                        </button>
                      </div>
                    )}

                    {cardSource === "saved" &&
                    (savedCardsQuery.data?.cards ?? []).length > 0 ? (
                      <div className="space-y-4">
                        {(savedCardsQuery.data?.cards ?? []).map((card) => (
                          <label
                            key={card.id}
                            className={`flex cursor-pointer items-center justify-between rounded-2xl border p-4 text-xs ${
                              selectedSavedCardId === card.id
                                ? "border-[#1F5C38] bg-[#F7F3EB]"
                                : "border-cultivida-forest/15"
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="radio"
                                name="savedCard"
                                checked={selectedSavedCardId === card.id}
                                onChange={() => setSelectedSavedCardId(card.id)}
                                className="accent-[#1F5C38]"
                              />
                              <div>
                                <span className="font-extrabold uppercase">
                                  {card.brand} •••• {card.last4}
                                </span>
                                <p className="text-[11px] text-cultivida-forest/65">
                                  {card.cardholderName} • Val.{" "}
                                  {String(card.expMonth).padStart(2, "0")}/{card.expYear}
                                </p>
                              </div>
                            </div>
                          </label>
                        ))}

                        <div className="max-w-[180px]">
                          <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                            CVV
                          </label>
                          <input
                            type="password"
                            inputMode="numeric"
                            required
                            maxLength={4}
                            value={savedCardCvv}
                            onChange={(e) =>
                              setSavedCardCvv(stripNonDigits(e.target.value).slice(0, 4))
                            }
                            placeholder="•••"
                            className="mt-1 w-full rounded-2xl border bg-[#F7F3EB]/60 px-4 py-2.5 text-center font-mono text-sm font-bold"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <InteractiveCreditCard3D
                          cardNumber={cardNumber}
                          cardholderName={cardholderName}
                          expMonth={expMonth}
                          expYear={expYear}
                          cvv={cvv}
                          isFlipped={isCvvFocused}
                        />

                        <div>
                          <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                            Número do Cartão
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            value={formatCardNumberUI(cardNumber)}
                            onFocus={() => setIsCvvFocused(false)}
                            onChange={(e) =>
                              setCardNumber(
                                stripNonDigits(e.target.value).slice(0, brand.maxDigits)
                              )
                            }
                            placeholder="0000 0000 0000 0000"
                            className="mt-1 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 font-mono text-sm font-bold tabular-nums"
                          />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                              Titular no Cartão
                            </label>
                            <input
                              type="text"
                              required
                              value={cardholderName}
                              onFocus={() => setIsCvvFocused(false)}
                              onChange={(e) => setCardholderName(e.target.value.toUpperCase())}
                              placeholder="NOME IMPRESSO"
                              className="mt-1 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-semibold uppercase"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                              CPF/CNPJ do Titular
                            </label>
                            <input
                              type="text"
                              inputMode="numeric"
                              required
                              value={formatCpfOrCnpj(holderDocument)}
                              onFocus={() => setIsCvvFocused(false)}
                              onChange={(e) =>
                                setHolderDocument(stripNonDigits(e.target.value).slice(0, 14))
                              }
                              placeholder="000.000.000-00"
                              className="mt-1 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-semibold tabular-nums"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3">
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={2}
                            value={expMonth}
                            onFocus={() => setIsCvvFocused(false)}
                            onChange={(e) =>
                              setExpMonth(stripNonDigits(e.target.value).slice(0, 2))
                            }
                            placeholder="MM"
                            className="rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-center font-mono text-sm font-bold"
                          />
                          <input
                            type="text"
                            inputMode="numeric"
                            required
                            maxLength={4}
                            value={expYear}
                            onFocus={() => setIsCvvFocused(false)}
                            onChange={(e) =>
                              setExpYear(stripNonDigits(e.target.value).slice(0, 4))
                            }
                            placeholder="AAAA"
                            className="rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-center font-mono text-sm font-bold"
                          />
                          <input
                            type="password"
                            inputMode="numeric"
                            required
                            maxLength={brand.cvvLength}
                            value={cvv}
                            onFocus={() => setIsCvvFocused(true)}
                            onBlur={() => setIsCvvFocused(false)}
                            onChange={(e) =>
                              setCvv(stripNonDigits(e.target.value).slice(0, brand.cvvLength))
                            }
                            placeholder="CVV"
                            className="rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-center font-mono text-sm font-bold"
                          />
                        </div>

                        <label className="flex items-center gap-2 text-xs font-semibold">
                          <input
                            type="checkbox"
                            checked={saveCardToWallet}
                            onChange={(e) => setSaveCardToWallet(e.target.checked)}
                            className="h-4 w-4 accent-[#1F5C38]"
                          />
                          <span>Salvar cartão tokenizado na minha carteira Cultivida</span>
                        </label>
                      </div>
                    )}

                    {/* Parcelamento até 3x sem juros */}
                    <div>
                      <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                        Parcelamento (Até 3x sem juros)
                      </label>
                      <select
                        value={installments}
                        onChange={(e) => setInstallments(Number(e.target.value))}
                        className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-bold tabular-nums"
                      >
                        {(quote?.installmentOptions ?? []).map((opt) => (
                          <option key={opt.installments} value={opt.installments}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Resumo Financeiro Server-Side */}
            <aside className="rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card lg:sticky lg:top-24 lg:col-span-5">
              <h2 className="font-display text-lg font-extrabold uppercase text-cultivida-forest">
                Resumo do Pedido
              </h2>

              <ul className="mt-4 divide-y divide-cultivida-forest/10 text-xs">
                {items.map((item) => (
                  <li key={item.variantId} className="flex justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-bold text-cultivida-forest">
                        {item.quantity}x {item.productName}
                      </p>
                      <p className="text-cultivida-forest/60">{item.variantLabel}</p>
                    </div>
                    <span className="font-extrabold tabular-nums text-cultivida-forest">
                      {formatBRL(item.unitPriceInCents * item.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 border-t border-cultivida-forest/10 pt-4">
                <label className="flex items-center gap-1.5 text-xs font-bold uppercase text-cultivida-forest/70">
                  <Tag className="h-3.5 w-3.5 text-[#1F5C38]" />
                  <span>Cupom Cultivida</span>
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    placeholder="Ex: CULTIVIDA10"
                    className="w-full rounded-xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-3 py-2 text-xs font-bold uppercase"
                  />
                  <button
                    type="button"
                    onClick={() => setAppliedCoupon(couponInput.trim().toUpperCase())}
                    className="rounded-xl bg-cultivida-forest px-4 py-2 text-xs font-extrabold text-white"
                  >
                    Aplicar
                  </button>
                </div>
                {quote?.couponError && (
                  <p className="mt-1.5 text-[11px] font-semibold text-red-600">
                    {quote.couponError}
                  </p>
                )}
              </div>

              <div className="mt-5 space-y-2 border-t border-cultivida-forest/10 pt-4 text-xs">
                <div className="flex justify-between">
                  <span className="text-cultivida-forest/70">Subtotal</span>
                  <span className="font-bold tabular-nums">
                    {quote ? formatBRL(quote.subtotalInCents) : "..."}
                  </span>
                </div>

                {quote && quote.couponDiscountInCents > 0 && (
                  <div className="flex justify-between text-[#1F5C38]">
                    <span>Cupom ({quote.appliedCouponCode})</span>
                    <span className="font-extrabold tabular-nums">
                      -{formatBRL(quote.couponDiscountInCents)}
                    </span>
                  </div>
                )}

                {quote && quote.pixDiscountInCents > 0 && (
                  <div className="flex justify-between text-[#1F5C38]">
                    <span>Desconto Pix (-3%)</span>
                    <span className="font-extrabold tabular-nums">
                      -{formatBRL(quote.pixDiscountInCents)}
                    </span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span className="flex items-center gap-1 text-cultivida-forest/70">
                    <Truck className="h-3.5 w-3.5 text-[#1F5C38]" />
                    <span>{quote?.shippingService ?? "Frete"}</span>
                  </span>
                  <span className="font-bold tabular-nums">
                    {quote
                      ? quote.shippingInCents === 0
                        ? "Grátis"
                        : formatBRL(quote.shippingInCents)
                      : "..."}
                  </span>
                </div>

                <div className="flex items-baseline justify-between border-t border-cultivida-forest/10 pt-3">
                  <span className="font-display text-sm font-extrabold uppercase">
                    Total Final
                  </span>
                  <span className="font-display text-2xl font-extrabold tabular-nums text-cultivida-forest">
                    {quote ? formatBRL(quote.totalInCents) : "..."}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={processing || !quote || !authenticated}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-[#1F5C38] px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-forest disabled:opacity-55 sm:text-sm"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processando com Segurança...</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" />
                    <span>
                      {paymentMethod === "PIX"
                        ? "Gerar Pix com 3% OFF"
                        : paymentMethod === "BOLETO"
                        ? "Emitir Boleto Registrado"
                        : "Pagar com Cartão Tokenizado"}
                    </span>
                  </>
                )}
              </button>
            </aside>
          </form>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
