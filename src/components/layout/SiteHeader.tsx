"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  CreditCard,
  Leaf,
  Menu,
  PackageCheck,
  Plus,
  Search,
  ShoppingBag,
  Store,
  User,
  X,
} from "lucide-react";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useCart } from "@/hooks/useCart";
import { useToast } from "@/hooks/useToast";
import {
  CULTIVIDA_BRAND,
  type CatalogProductDTO,
} from "@/lib/catalog/seed-data";
import { formatBRL } from "@/lib/catalog/service";
import { ProductPackagingIllustration } from "@/components/home/ProductPackagingIllustration";

interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

interface SiteHeaderProps {
  products?: CatalogProductDTO[];
}

export function SiteHeader({ products = [] }: SiteHeaderProps) {
  const queryClient = useQueryClient();
  const { authenticated, user } = useAuthSession();
  const { totalItemsCount, isHydrated, openDrawer, addItem } = useCart();
  const { notify } = useToast();

  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const notificationsQuery = useQuery<{
    notifications: NotificationItem[];
    unreadCount: number;
  }>({
    queryKey: ["cultivida-notifications"],
    enabled: authenticated,
    refetchInterval: 25_000,
    queryFn: async () => {
      const res = await fetch("/api/notifications", { credentials: "include" });
      if (!res.ok) return { notifications: [], unreadCount: 0 };
      return (await res.json()) as {
        notifications: NotificationItem[];
        unreadCount: number;
      };
    },
  });

  const handleMarkAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] });
  };

  const handleMarkSingleRead = async (id: string) => {
    await fetch("/api/notifications", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notificationId: id }),
    });
    await queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] });
  };

  const filteredSearchProducts = products.filter((p) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.subtitle.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q)
    );
  });

  const firstName = user?.fullName.split(" ")[0] ?? "Conta";
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const isStaff = user?.role === "OPERATOR" || user?.role === "ADMIN";

  return (
    <>
      <header
        className={`sticky top-0 z-50 w-full transition-all duration-300 ${
          scrolled
            ? "border-b border-cultivida-forest/10 bg-[#F7F3EB]/95 shadow-sm backdrop-blur-md"
            : "border-b border-cultivida-forest/5 bg-[#F7F3EB]/90 backdrop-blur-sm"
        }`}
      >
        {/* Topbar Comercial Cultivida Garibaldi/RS */}
        <div className="bg-[#1F5C38] px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-[#FFFDF9]">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span className="hidden md:inline">
              🌱 {CULTIVIDA_BRAND.slogan} • <strong>Garibaldi/RS</strong>
            </span>
            <span className="mx-auto md:mx-0">
              <strong>3% OFF no Pix</strong> • Até <strong>3x sem juros</strong> • Frete Grátis Sul a partir de{" "}
              <strong className="tabular-nums">R$ 149</strong>
            </span>
            <span className="hidden items-center gap-2 text-emerald-100 lg:inline-flex">
              <span>WhatsApp {CULTIVIDA_BRAND.whatsappDisplay}</span>
            </span>
          </div>
        </div>

        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-20 sm:px-6 lg:px-8">
          {/* Logo Cultivida */}
          <Link
            href="/"
            className="group flex items-center gap-2.5 focus:outline-none"
            aria-label="Cultivida Produtos Naturais — Início"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F5C38] text-white shadow-sm transition-transform duration-300 group-hover:scale-105">
              <Leaf className="h-5 w-5" />
            </span>
            <div className="flex flex-col">
              <span className="font-display text-xl font-extrabold tracking-tight text-cultivida-forest sm:text-2xl">
                culti<span className="text-[#1F5C38]">vida</span>
              </span>
              <span className="-mt-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-cultivida-forest/65">
                Produtos Naturais
              </span>
            </div>
          </Link>

          {/* Navegação Principal Oficial */}
          <nav aria-label="Navegação principal" className="hidden items-center gap-5 xl:flex">
            <Link
              href="/produtos"
              className="text-xs font-extrabold uppercase tracking-wider text-cultivida-forest/85 transition hover:text-[#1F5C38]"
            >
              Nossos Produtos
            </Link>
            <Link
              href="/quem-somos"
              className="text-xs font-extrabold uppercase tracking-wider text-cultivida-forest/85 transition hover:text-[#1F5C38]"
            >
              Quem Somos
            </Link>
            <Link
              href="/blog"
              className="text-xs font-extrabold uppercase tracking-wider text-cultivida-forest/85 transition hover:text-[#1F5C38]"
            >
              Blog
            </Link>
            <Link
              href="/lojista"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1F5C38]/25 bg-[#1F5C38]/10 px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1F5C38] transition hover:bg-[#1F5C38] hover:text-white"
            >
              <Store className="h-3.5 w-3.5" />
              <span>Oi, Lojista!</span>
            </Link>
            <Link
              href="/contato"
              className="text-xs font-extrabold uppercase tracking-wider text-cultivida-forest/85 transition hover:text-[#1F5C38]"
            >
              Contato
            </Link>
          </nav>

          {/* Ações: Busca, Notificações, Expedição (RBAC), Conta e Carrinho */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {products.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Buscar produtos Cultivida"
                className="inline-flex items-center gap-1.5 rounded-full border border-cultivida-forest/15 bg-white px-3 py-2 text-xs font-bold text-cultivida-forest transition hover:border-[#1F5C38]"
              >
                <Search className="h-4 w-4 text-[#1F5C38]" />
                <span className="hidden md:inline">Buscar</span>
              </button>
            )}

            {isStaff && (
              <Link
                href="/operacao"
                className="hidden items-center gap-1.5 rounded-full bg-amber-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-amber-700 sm:inline-flex"
              >
                <PackageCheck className="h-4 w-4" />
                <span>Expedição</span>
              </Link>
            )}

            {/* Central de Notificações In-App */}
            {authenticated && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Abrir notificações"
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-cultivida-forest/15 bg-white text-cultivida-forest transition hover:border-[#1F5C38]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#8F3D22] px-1 text-[10px] font-extrabold tabular-nums text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.97 }}
                      className="absolute right-0 mt-2 w-80 overflow-hidden rounded-3xl border border-cultivida-forest/15 bg-white shadow-floating sm:w-96"
                    >
                      <div className="flex items-center justify-between border-b border-cultivida-forest/10 bg-[#F7F3EB] px-4 py-3">
                        <span className="font-display text-xs font-extrabold uppercase tracking-wider text-cultivida-forest">
                          Notificações ({unreadCount} não lidas)
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1F5C38] hover:underline"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>Ler todas</span>
                          </button>
                        )}
                      </div>

                      <div className="max-h-80 divide-y divide-cultivida-forest/10 overflow-y-auto">
                        {(notificationsQuery.data?.notifications ?? []).length === 0 ? (
                          <p className="p-6 text-center text-xs text-cultivida-forest/60">
                            Nenhuma notificação registrada até o momento.
                          </p>
                        ) : (
                          (notificationsQuery.data?.notifications ?? []).map((n) => (
                            <Link
                              key={n.id}
                              href={n.actionUrl ?? "/conta"}
                              onClick={() => {
                                if (!n.isRead) void handleMarkSingleRead(n.id);
                                setNotifOpen(false);
                              }}
                              className={`block px-4 py-3 text-left transition hover:bg-[#F7F3EB]/70 ${
                                n.isRead ? "opacity-75" : "bg-emerald-50/50"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-extrabold text-cultivida-forest">
                                  {n.title}
                                </p>
                                {!n.isRead && (
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-[#1F5C38]" />
                                )}
                              </div>
                              <p className="mt-0.5 text-[11px] leading-relaxed text-cultivida-forest/75">
                                {n.body}
                              </p>
                              <span className="mt-1 block text-[10px] text-cultivida-forest/50">
                                {new Date(n.createdAt).toLocaleString("pt-BR")}
                              </span>
                            </Link>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {authenticated ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/conta/cartoes"
                  title="Carteira de Cartões Tokenizados"
                  className="hidden h-9 w-9 items-center justify-center rounded-full border border-cultivida-forest/15 bg-white text-cultivida-forest transition hover:border-[#1F5C38] sm:inline-flex"
                >
                  <CreditCard className="h-4 w-4" />
                </Link>
                <Link
                  href="/conta"
                  className="inline-flex items-center gap-1.5 rounded-full border border-cultivida-forest/15 bg-white px-3 py-2 text-xs font-bold text-cultivida-forest transition hover:border-[#1F5C38]"
                >
                  <User className="h-4 w-4 text-[#1F5C38]" />
                  <span className="max-w-[84px] truncate">{firstName}</span>
                </Link>
              </div>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-cultivida-forest/15 bg-white px-3.5 py-2 text-xs font-bold text-cultivida-forest transition hover:border-[#1F5C38]"
              >
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">Minha Conta</span>
              </Link>
            )}

            <button
              type="button"
              onClick={openDrawer}
              aria-label="Abrir carrinho lateral"
              className="relative inline-flex items-center gap-1.5 rounded-full bg-[#1F5C38] px-3.5 py-2 text-xs font-extrabold text-white shadow-sm transition hover:bg-cultivida-forest"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="tabular-nums">{isHydrated ? totalItemsCount : 0}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu mobile"
              className="inline-flex items-center justify-center rounded-xl border border-cultivida-forest/15 bg-white p-2 text-cultivida-forest xl:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Menu Mobile */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-cultivida-forest/10 bg-[#F7F3EB] xl:hidden"
            >
              <div className="flex flex-col gap-1.5 px-4 py-4 text-sm font-bold">
                <Link href="/produtos" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 hover:bg-white">
                  Nossos Produtos
                </Link>
                <Link href="/quem-somos" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 hover:bg-white">
                  Quem Somos
                </Link>
                <Link href="/blog" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 hover:bg-white">
                  Blog Cultivida
                </Link>
                <Link href="/lojista" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-[#1F5C38]/10 px-3 py-2 text-[#1F5C38]">
                  Oi, Lojista! (Portal B2B)
                </Link>
                <Link href="/contato" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2 hover:bg-white">
                  Contato (Garibaldi/RS)
                </Link>
                {isStaff && (
                  <Link href="/operacao" onClick={() => setMobileMenuOpen(false)} className="rounded-xl bg-amber-100 px-3 py-2 text-amber-950">
                    Painel de Expedição Operacional
                  </Link>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Modal Instantâneo de Busca */}
      <AnimatePresence>
        {searchOpen && (
          <div className="fixed inset-0 z-[75] flex items-start justify-center p-4 pt-20">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSearchOpen(false)}
              className="fixed inset-0 bg-cultivida-forest/60 backdrop-blur-sm"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Buscar produtos Cultivida"
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              className="relative z-10 w-full max-w-2xl overflow-hidden rounded-3xl border border-cultivida-forest/15 bg-[#F7F3EB] shadow-floating"
            >
              <div className="flex items-center gap-3 border-b border-cultivida-forest/10 bg-white px-5 py-4">
                <Search className="h-5 w-5 text-[#1F5C38]" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Busque por amendoim, coco, cacau, castanha, casca da uva..."
                  className="w-full bg-transparent text-sm font-medium text-cultivida-forest placeholder:text-cultivida-forest/45 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded-lg p-1 text-cultivida-forest/60 hover:text-cultivida-forest"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="max-h-[60vh] divide-y divide-cultivida-forest/10 overflow-y-auto p-3">
                {filteredSearchProducts.length === 0 ? (
                  <p className="py-10 text-center text-sm text-cultivida-forest/65">
                    Nenhum creme encontrado para &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  filteredSearchProducts.map((prod) => {
                    const defaultVar = prod.variants.find((v) => v.isDefault) ?? prod.variants[0]!;
                    return (
                      <div
                        key={prod.id}
                        className="flex items-center justify-between gap-4 rounded-2xl p-3 transition hover:bg-white"
                      >
                        <div className="flex items-center gap-3">
                          <ProductPackagingIllustration
                            primaryHex={prod.primaryHex}
                            creamFillHex={prod.creamFillHex}
                            productName={prod.name}
                            labelTopLine={prod.labelTopLine}
                            labelBottomLine={prod.labelBottomLine}
                            cutoutAssetPath={prod.cutoutAssetPath}
                            size="sm"
                          />
                          <div>
                            <h4 className="text-sm font-extrabold text-cultivida-forest">
                              {prod.name}
                            </h4>
                            <p className="text-xs text-cultivida-forest/70">
                              {defaultVar.label} •{" "}
                              <strong className="tabular-nums text-[#1F5C38]">
                                {formatBRL(defaultVar.pixPriceInCents)} no Pix
                              </strong>{" "}
                              <span className="tabular-nums opacity-70">
                                ({formatBRL(defaultVar.priceInCents)} em até 3x)
                              </span>
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            addItem(prod, defaultVar, 1, true);
                            setSearchOpen(false);
                            notify({
                              title: `${prod.name} adicionado`,
                              description: `${defaultVar.label} • Pix ${formatBRL(defaultVar.pixPriceInCents)}`,
                              tone: "success",
                            });
                          }}
                          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1F5C38] text-white transition hover:bg-cultivida-forest"
                          aria-label={`Adicionar ${prod.name} ao carrinho`}
                        >
                          <Plus className="h-5 w-5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
