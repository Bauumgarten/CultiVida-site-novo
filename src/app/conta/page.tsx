"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileUp,
  HelpCircle,
  History,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Package,
  PackageCheck,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Truck,
  User,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CardWalletManager } from "@/components/cards/CardWalletManager";
import { PasswordStrengthMeter } from "@/components/ui/PasswordStrengthMeter";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useToast } from "@/hooks/useToast";
import { formatBRL } from "@/lib/catalog/service";
import { formatCep, formatPhoneBR, stripNonDigits } from "@/lib/validators/cpf-cnpj";

type AccountTab =
  | "pedidos"
  | "notificacoes"
  | "perfil"
  | "enderecos"
  | "cartoes"
  | "seguranca";

interface AddressRecord {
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

interface OrderRecord {
  id: string;
  orderNumber: string;
  status:
    | "PENDING_PAYMENT"
    | "PAYMENT_UNDER_REVIEW"
    | "PAID"
    | "PREPARING_SHIPMENT"
    | "SHIPPED"
    | "DELIVERED"
    | "CANCELLED"
    | "REFUNDED";
  proofStatus: "NONE" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  paymentChannel: "PIX" | "CREDIT_CARD" | "BOLETO";
  subtotalInCents: number;
  couponDiscountInCents: number;
  pixDiscountInCents: number;
  shippingInCents: number;
  totalInCents: number;
  shippingService: string;
  carrierName: string | null;
  trackingCode: string | null;
  trackingUrl: string | null;
  invoiceObjectId: string | null;
  addressConfirmedAt: string | null;
  shippingAddressSnapshot: {
    recipientName?: string;
    cep?: string;
    street?: string;
    number?: string;
    complement?: string | null;
    neighborhood?: string;
    city?: string;
    state?: string;
  };
  createdAt: string;
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantLabelSnapshot: string;
    unitPriceInCents: number;
    quantity: number;
    lineTotalInCents: number;
  }>;
  timelineEvents: Array<{
    id: string;
    toStatus: string;
    title: string;
    description: string | null;
    createdAt: string;
  }>;
  transactions: Array<{
    id: string;
    channel: "PIX" | "CREDIT_CARD" | "BOLETO";
    status: string;
    installments: number;
    cardBrand: string | null;
    cardLast4: string | null;
    pixQrCode: string | null;
    boletoDigitableLine: string | null;
    boletoPdfUrl: string | null;
  }>;
  paymentProofs: Array<{
    id: string;
    storedObjectId: string;
    status: string;
    rejectionReason: string | null;
    createdAt: string;
  }>;
  supportTickets: Array<{
    id: string;
    type: string;
    subject: string;
    status: string;
  }>;
}

interface AuditLogRecord {
  id: string;
  action: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  entityType: string;
  ipAddress: string | null;
  createdAt: string;
}

interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

const ORDER_STATUS_BADGE: Record<
  OrderRecord["status"],
  { label: string; classes: string }
> = {
  PENDING_PAYMENT: { label: "Aguardando Pagamento", classes: "bg-amber-100 text-amber-900" },
  PAYMENT_UNDER_REVIEW: { label: "Comprovante em Análise", classes: "bg-orange-100 text-orange-900" },
  PAID: { label: "Pagamento Confirmado", classes: "bg-emerald-100 text-emerald-900" },
  PREPARING_SHIPMENT: { label: "Em Separação (Garibaldi/RS)", classes: "bg-blue-100 text-blue-900" },
  SHIPPED: { label: "Enviado / Em Transporte", classes: "bg-indigo-100 text-indigo-900" },
  DELIVERED: { label: "Entregue", classes: "bg-emerald-200 text-emerald-950" },
  CANCELLED: { label: "Cancelado", classes: "bg-red-100 text-red-900" },
  REFUNDED: { label: "Estornado", classes: "bg-neutral-200 text-neutral-800" },
};

export default function CustomerAccountDashboardPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, authenticated, isLoading: authLoading, logout, invalidateSession } =
    useAuthSession();
  const { notify } = useToast();

  const [activeTab, setActiveTab] = useState<AccountTab>("pedidos");

  // Perfil
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Senha & 2FA
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [totpSetupData, setTotpSetupData] = useState<{
    secretBase32: string;
    otpauthUrl: string;
  } | null>(null);
  const [totpConfirmCode, setTotpConfirmCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);

  // Novo endereço
  const [showNewAddress, setShowNewAddress] = useState(false);
  const [addrLabel, setAddrLabel] = useState("Casa");
  const [addrRecipient, setAddrRecipient] = useState("");
  const [addrCep, setAddrCep] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrNumber, setAddrNumber] = useState("");
  const [addrComplement, setAddrComplement] = useState("");
  const [addrNeighborhood, setAddrNeighborhood] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [savingAddress, setSavingAddress] = useState(false);

  // Ações interativas nos Pedidos (Comprovante, Ajuste Endereço, Suporte)
  const [activeProofOrderId, setActiveProofOrderId] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofNotes, setProofNotes] = useState("");
  const [busyOrderAction, setBusyOrderAction] = useState<string | null>(null);

  const [editingAddrOrderId, setEditingAddrOrderId] = useState<string | null>(null);
  const [chgCep, setChgCep] = useState("");
  const [chgStreet, setChgStreet] = useState("");
  const [chgNumber, setChgNumber] = useState("");
  const [chgComplement, setChgComplement] = useState("");
  const [chgNeighborhood, setChgNeighborhood] = useState("");
  const [chgCity, setChgCity] = useState("");
  const [chgState, setChgState] = useState("RS");
  const [chgNotes, setChgNotes] = useState("");

  const [ticketOrderId, setTicketOrderId] = useState<string | null>(null);
  const [ticketType, setTicketType] = useState<"EXCHANGE" | "DAMAGE" | "DELIVERY_ISSUE" | "GENERAL">("GENERAL");
  const [ticketSubject, setTicketSubject] = useState("");
  const [ticketDesc, setTicketDesc] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone);
      setMarketingOptIn(user.marketingOptIn);
      setAddrRecipient(user.fullName);
    }
  }, [user]);

  const ordersQuery = useQuery<{ orders: OrderRecord[] }>({
    queryKey: ["cultivida-orders"],
    enabled: authenticated,
    queryFn: async () => {
      const res = await fetch("/api/account/orders", { credentials: "include" });
      if (!res.ok) return { orders: [] };
      return (await res.json()) as { orders: OrderRecord[] };
    },
  });

  const notificationsQuery = useQuery<{
    notifications: NotificationRecord[];
    unreadCount: number;
  }>({
    queryKey: ["cultivida-notifications"],
    enabled: authenticated,
    queryFn: async () => {
      const res = await fetch("/api/notifications", { credentials: "include" });
      if (!res.ok) return { notifications: [], unreadCount: 0 };
      return (await res.json()) as {
        notifications: NotificationRecord[];
        unreadCount: number;
      };
    },
  });

  const addressesQuery = useQuery<{ addresses: AddressRecord[] }>({
    queryKey: ["cultivida-addresses"],
    enabled: authenticated && activeTab === "enderecos",
    queryFn: async () => {
      const res = await fetch("/api/account/addresses", { credentials: "include" });
      if (!res.ok) return { addresses: [] };
      return (await res.json()) as { addresses: AddressRecord[] };
    },
  });

  const auditQuery = useQuery<{ logs: AuditLogRecord[] }>({
    queryKey: ["cultivida-audit-logs"],
    enabled: authenticated && activeTab === "seguranca",
    queryFn: async () => {
      const res = await fetch("/api/account/audit-logs", { credentials: "include" });
      if (!res.ok) return { logs: [] };
      return (await res.json()) as { logs: AuditLogRecord[] };
    },
  });

  const refreshOrderData = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["cultivida-orders"] }),
      queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] }),
    ]);
  };

  const handleConfirmAddress = async (orderId: string) => {
    setBusyOrderAction(orderId);
    try {
      const res = await fetch(`/api/account/orders/${orderId}/confirm-address`, {
        method: "POST",
        credentials: "include",
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao confirmar endereço.");
      await refreshOrderData();
      notify({ title: data.message ?? "Endereço confirmado!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setBusyOrderAction(null);
    }
  };

  const handleUploadProof = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    if (!proofFile) {
      notify({ title: "Selecione o comprovante (PDF, PNG ou JPG)", tone: "error" });
      return;
    }
    setBusyOrderAction(orderId);
    try {
      const fd = new FormData();
      fd.append("file", proofFile);
      if (proofNotes) fd.append("notes", proofNotes);

      const res = await fetch(`/api/account/orders/${orderId}/proof`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha no upload.");

      setProofFile(null);
      setProofNotes("");
      setActiveProofOrderId(null);
      await refreshOrderData();
      notify({
        title: "Comprovante enviado (PENDING_REVIEW)",
        description: data.message,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Comprovante recusado",
        description: err instanceof Error ? err.message : "Máximo 5 MB (PDF/JPG/PNG).",
        tone: "error",
      });
    } finally {
      setBusyOrderAction(null);
    }
  };

  const handleSubmitOrderAddressChange = async (e: React.FormEvent, order: OrderRecord) => {
    e.preventDefault();
    setBusyOrderAction(order.id);
    try {
      const res = await fetch(`/api/account/orders/${order.id}/address-change`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: order.shippingAddressSnapshot.recipientName ?? user?.fullName ?? "Cliente",
          cep: stripNonDigits(chgCep),
          street: chgStreet,
          number: chgNumber,
          complement: chgComplement,
          neighborhood: chgNeighborhood,
          city: chgCity,
          state: chgState.toUpperCase(),
          deliveryNotes: chgNotes,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro na solicitação.");

      setEditingAddrOrderId(null);
      await refreshOrderData();
      notify({
        title: "Solicitação processada",
        description: data.message,
        tone: "info",
      });
    } catch (err) {
      notify({
        title: "Atenção",
        description: err instanceof Error ? err.message : "Verifique o endereço.",
        tone: "error",
      });
    } finally {
      setBusyOrderAction(null);
    }
  };

  const handleConfirmDelivery = async (orderId: string) => {
    setBusyOrderAction(orderId);
    try {
      const res = await fetch(`/api/account/orders/${orderId}/confirm-delivery`, {
        method: "POST",
        credentials: "include",
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao confirmar recebimento.");
      await refreshOrderData();
      notify({ title: data.message ?? "Entrega confirmada!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setBusyOrderAction(null);
    }
  };

  const handleCreateSupportTicket = async (e: React.FormEvent, orderId: string) => {
    e.preventDefault();
    setBusyOrderAction(orderId);
    try {
      const res = await fetch(`/api/account/orders/${orderId}/support`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: ticketType,
          subject: ticketSubject,
          description: ticketDesc,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao abrir chamado.");

      setTicketOrderId(null);
      setTicketSubject("");
      setTicketDesc("");
      await refreshOrderData();
      notify({ title: data.message ?? "Chamado registrado!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Verifique os campos.",
        tone: "error",
      });
    } finally {
      setBusyOrderAction(null);
    }
  };

  const handleOpenPresigned = async (objectId: string) => {
    const res = await fetch(`/api/uploads/${objectId}/presign`, { credentials: "include" });
    const data = (await res.json()) as { presignedUrl?: string; error?: string };
    if (res.ok && data.presignedUrl) {
      window.open(data.presignedUrl, "_blank", "noopener,noreferrer");
    } else {
      notify({ title: data.error ?? "Acesso não autorizado", tone: "error" });
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          phone: stripNonDigits(phone),
          marketingOptIn,
        }),
      });
      if (!res.ok) throw new Error("Erro ao salvar perfil.");
      await invalidateSession();
      notify({ title: "Perfil atualizado com sucesso", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao alterar senha.");
      setCurrentPassword("");
      setNewPassword("");
      notify({ title: "Senha atualizada com segurança!", tone: "success" });
    } catch (err) {
      notify({
        title: "Falha",
        description: err instanceof Error ? err.message : "Verifique os requisitos.",
        tone: "error",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleInitTotp = async () => {
    const res = await fetch("/api/auth/2fa/setup", { credentials: "include" });
    const data = (await res.json()) as { secretBase32?: string; otpauthUrl?: string };
    if (res.ok && data.secretBase32 && data.otpauthUrl) {
      setTotpSetupData({ secretBase32: data.secretBase32, otpauthUrl: data.otpauthUrl });
    }
  };

  const handleConfirmTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/auth/2fa/setup", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: totpConfirmCode }),
    });
    const data = (await res.json()) as { backupCodes?: string[]; error?: string };
    if (res.ok) {
      setBackupCodes(data.backupCodes ?? []);
      setTotpSetupData(null);
      setTotpConfirmCode("");
      await invalidateSession();
      notify({ title: "2FA TOTP ativado!", tone: "success" });
    } else {
      notify({ title: data.error ?? "Código inválido", tone: "error" });
    }
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAddress(true);
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrRecipient,
          cep: stripNonDigits(addrCep),
          street: addrStreet,
          number: addrNumber,
          complement: addrComplement,
          neighborhood: addrNeighborhood,
          city: addrCity,
          state: addrState.toUpperCase(),
          isDefaultShipping: true,
          isDefaultBilling: true,
        }),
      });
      if (!res.ok) throw new Error("Verifique os campos do endereço.");
      setShowNewAddress(false);
      await queryClient.invalidateQueries({ queryKey: ["cultivida-addresses"] });
      notify({ title: "Endereço salvo!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setSavingAddress(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F7F3EB]">
        <SiteHeader />
        <div className="mx-auto max-w-6xl px-4 py-16">
          <div className="h-44 animate-pulse rounded-3xl bg-white" />
        </div>
      </div>
    );
  }

  if (!authenticated || !user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
        <SiteHeader />
        <main className="flex flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-extrabold text-cultivida-forest">
            Sua sessão expirou
          </h1>
          <Link
            href="/login"
            className="mt-4 rounded-full bg-[#1F5C38] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white"
          >
            Fazer Login Novamente
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;
  const isStaff = user.role === "OPERATOR" || user.role === "ADMIN";

  const tabs: Array<{ id: AccountTab; label: string; icon: React.ElementType; badge?: number }> = [
    { id: "pedidos", label: "Meus Pedidos & Rastreio", icon: Package },
    { id: "notificacoes", label: "Notificações", icon: Bell, badge: unreadCount },
    { id: "perfil", label: "Dados & 2FA", icon: User },
    { id: "enderecos", label: "Endereços", icon: MapPin },
    { id: "cartoes", label: "Carteira de Cartões", icon: CreditCard },
    { id: "seguranca", label: "Auditoria LGPD", icon: History },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        {/* Topo da Conta */}
        <div className="flex flex-col justify-between gap-6 rounded-[2rem] bg-[#163A24] p-6 text-white shadow-card sm:flex-row sm:items-center sm:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-3 py-1 text-[11px] font-extrabold text-emerald-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                Perfil: {user.role}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tabular-nums text-emerald-50">
                {user.documentType}: {user.maskedDocument}
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
              Olá, {user.fullName}
            </h1>
            <p className="mt-0.5 text-xs text-emerald-100/80">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isStaff && (
              <Link
                href="/operacao"
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest shadow-sm hover:bg-amber-400"
              >
                <PackageCheck className="h-4 w-4" />
                <span>Painel de Expedição</span>
              </Link>
            )}
            {user.role === "B2B_RESELLER" && (
              <Link
                href="/lojista"
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest"
              >
                <span>Portal Documentos B2B</span>
              </Link>
            )}
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push("/");
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-red-600"
            >
              <LogOut className="h-4 w-4" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Abas */}
        <div role="tablist" className="mt-6 flex gap-2 overflow-x-auto pb-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full px-5 py-3 text-xs font-extrabold uppercase tracking-wider transition ${
                  active
                    ? "bg-[#1F5C38] text-white shadow-sm"
                    : "border border-cultivida-forest/12 bg-white text-cultivida-forest hover:border-[#1F5C38]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span className="rounded-full bg-[#8F3D22] px-1.5 py-0.5 text-[10px] text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-6">
          {/* ABA 1: PEDIDOS, TIMELINE, COMPROVANTE MANUAL, AJUSTE DE ENDEREÇO & RASTREIO */}
          {activeTab === "pedidos" && (
            <div className="space-y-5">
              {(ordersQuery.data?.orders ?? []).length === 0 ? (
                <div className="rounded-3xl border border-cultivida-forest/10 bg-white p-12 text-center shadow-card">
                  <Package className="mx-auto h-10 w-10 text-[#1F5C38]" />
                  <h3 className="mt-3 font-display text-lg font-extrabold text-cultivida-forest">
                    Nenhum pedido registrado ainda
                  </h3>
                  <Link
                    href="/produtos"
                    className="mt-4 inline-flex rounded-full bg-[#1F5C38] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white"
                  >
                    Explorar Nossos Produtos
                  </Link>
                </div>
              ) : (
                (ordersQuery.data?.orders ?? []).map((order) => {
                  const badge = ORDER_STATUS_BADGE[order.status];
                  const tx = order.transactions[0];
                  const canAdjustAddress =
                    order.status === "PENDING_PAYMENT" ||
                    order.status === "PAYMENT_UNDER_REVIEW" ||
                    order.status === "PAID" ||
                    order.status === "PREPARING_SHIPMENT";
                  const canSendProof =
                    order.status === "PENDING_PAYMENT" ||
                    order.status === "PAYMENT_UNDER_REVIEW";

                  return (
                    <div
                      key={order.id}
                      className="space-y-4 rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
                    >
                      {/* Cabeçalho do Pedido */}
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cultivida-forest/10 pb-4">
                        <div>
                          <span className="font-mono text-xs font-extrabold text-[#1F5C38]">
                            Pedido #{order.orderNumber}
                          </span>
                          <p className="text-xs text-cultivida-forest/65">
                            {new Date(order.createdAt).toLocaleString("pt-BR")} • {order.shippingService}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className={`rounded-full px-3.5 py-1 text-xs font-extrabold ${badge.classes}`}>
                            {badge.label}
                          </span>
                          <span className="font-display text-xl font-extrabold tabular-nums text-cultivida-forest">
                            {formatBRL(order.totalInCents)}
                          </span>
                        </div>
                      </div>

                      {/* Rastreio & Nota Fiscal Privada quando enviado */}
                      {(order.trackingCode || order.invoiceObjectId) && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
                          {order.trackingCode && (
                            <div className="flex items-center gap-2 font-bold text-indigo-950">
                              <Truck className="h-4 w-4 text-indigo-700" />
                              <span>
                                {order.carrierName ?? "Transportadora"} • Rastreio:{" "}
                                <code className="rounded bg-white px-2 py-0.5 font-mono">
                                  {order.trackingCode}
                                </code>
                              </span>
                            </div>
                          )}

                          {order.invoiceObjectId && (
                            <button
                              type="button"
                              onClick={() => handleOpenPresigned(order.invoiceObjectId!)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5C38] px-3.5 py-1.5 font-extrabold text-white"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>Baixar Nota Fiscal (URL 120s)</span>
                            </button>
                          )}
                        </div>
                      )}

                      {/* Itens */}
                      <ul className="divide-y divide-cultivida-forest/5 text-xs">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex justify-between py-2">
                            <span>
                              <strong>{item.quantity}x</strong> {item.productNameSnapshot} (
                              {item.variantLabelSnapshot})
                            </span>
                            <span className="font-bold tabular-nums">
                              {formatBRL(item.lineTotalInCents)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {/* Endereço Snapshot + Confirmação/Ajuste Pré-Envio */}
                      <div className="rounded-2xl bg-[#F7F3EB]/70 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-extrabold text-cultivida-forest">
                              Entrega: {order.shippingAddressSnapshot.street},{" "}
                              {order.shippingAddressSnapshot.number} —{" "}
                              {order.shippingAddressSnapshot.city}/{order.shippingAddressSnapshot.state} (CEP{" "}
                              {formatCep(order.shippingAddressSnapshot.cep ?? "")})
                            </p>
                            {order.addressConfirmedAt && (
                              <p className="mt-0.5 font-bold text-[#1F5C38]">
                                ✓ Endereço confirmado em{" "}
                                {new Date(order.addressConfirmedAt).toLocaleString("pt-BR")}
                              </p>
                            )}
                          </div>

                          {canAdjustAddress && (
                            <div className="flex flex-wrap gap-2">
                              {!order.addressConfirmedAt && (
                                <button
                                  type="button"
                                  disabled={busyOrderAction === order.id}
                                  onClick={() => handleConfirmAddress(order.id)}
                                  className="rounded-full bg-[#1F5C38] px-3.5 py-1.5 font-extrabold text-white"
                                >
                                  Confirmar Endereço
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAddrOrderId((prev) =>
                                    prev === order.id ? null : order.id
                                  );
                                  setChgCep(formatCep(order.shippingAddressSnapshot.cep ?? ""));
                                  setChgStreet(order.shippingAddressSnapshot.street ?? "");
                                  setChgNumber(order.shippingAddressSnapshot.number ?? "");
                                  setChgComplement(order.shippingAddressSnapshot.complement ?? "");
                                  setChgNeighborhood(order.shippingAddressSnapshot.neighborhood ?? "");
                                  setChgCity(order.shippingAddressSnapshot.city ?? "");
                                  setChgState(order.shippingAddressSnapshot.state ?? "RS");
                                }}
                                className="rounded-full border border-cultivida-forest/20 bg-white px-3.5 py-1.5 font-bold text-cultivida-forest"
                              >
                                Solicitar Ajuste Pré-Envio
                              </button>
                            </div>
                          )}
                        </div>

                        {editingAddrOrderId === order.id && (
                          <form
                            onSubmit={(e) => handleSubmitOrderAddressChange(e, order)}
                            className="mt-4 grid gap-3 border-t border-cultivida-forest/10 pt-4 sm:grid-cols-6"
                          >
                            <input
                              type="text"
                              required
                              value={chgCep}
                              onChange={(e) => setChgCep(formatCep(e.target.value))}
                              placeholder="CEP"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 font-bold sm:col-span-2"
                            />
                            <input
                              type="text"
                              required
                              value={chgStreet}
                              onChange={(e) => setChgStreet(e.target.value)}
                              placeholder="Rua / Av."
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-3"
                            />
                            <input
                              type="text"
                              required
                              value={chgNumber}
                              onChange={(e) => setChgNumber(e.target.value)}
                              placeholder="Nº"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-1"
                            />
                            <input
                              type="text"
                              value={chgComplement}
                              onChange={(e) => setChgComplement(e.target.value)}
                              placeholder="Complemento"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-2"
                            />
                            <input
                              type="text"
                              required
                              value={chgNeighborhood}
                              onChange={(e) => setChgNeighborhood(e.target.value)}
                              placeholder="Bairro"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-2"
                            />
                            <input
                              type="text"
                              required
                              value={chgCity}
                              onChange={(e) => setChgCity(e.target.value)}
                              placeholder="Cidade"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-1"
                            />
                            <input
                              type="text"
                              maxLength={2}
                              required
                              value={chgState}
                              onChange={(e) => setChgState(e.target.value.toUpperCase())}
                              placeholder="UF"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 text-center font-bold uppercase sm:col-span-1"
                            />
                            <input
                              type="text"
                              value={chgNotes}
                              onChange={(e) => setChgNotes(e.target.value)}
                              placeholder="Observação para transportadora (ex: portaria 24h)"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 sm:col-span-4"
                            />
                            <button
                              type="submit"
                              className="rounded-xl bg-[#1F5C38] px-4 py-2 font-extrabold text-white sm:col-span-2"
                            >
                              Recalcular & Enviar
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Ações de Pagamento (Pix / Boleto / Upload Comprovante Manual) + Entrega + Suporte */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          {tx?.channel === "PIX" &&
                            order.status === "PENDING_PAYMENT" &&
                            tx.pixQrCode && (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(tx.pixQrCode!);
                                  notify({ title: "Pix Copia e Cola copiado!", tone: "success" });
                                }}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5C38] px-3.5 py-1.5 font-extrabold text-white"
                              >
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copiar Pix</span>
                              </button>
                            )}

                          {tx?.channel === "BOLETO" && tx.boletoDigitableLine && (
                            <button
                              type="button"
                              onClick={() => {
                                void navigator.clipboard.writeText(tx.boletoDigitableLine!);
                                notify({ title: "Linha digitável copiada!", tone: "success" });
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full bg-cultivida-forest px-3.5 py-1.5 font-extrabold text-white"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copiar Boleto</span>
                            </button>
                          )}

                          {canSendProof && (
                            <button
                              type="button"
                              onClick={() =>
                                setActiveProofOrderId((prev) =>
                                  prev === order.id ? null : order.id
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#1F5C38] px-3.5 py-1.5 font-extrabold text-[#1F5C38]"
                            >
                              <FileUp className="h-3.5 w-3.5" />
                              <span>Enviar Comprovante Manual</span>
                            </button>
                          )}

                          {order.status === "SHIPPED" && (
                            <button
                              type="button"
                              disabled={busyOrderAction === order.id}
                              onClick={() => handleConfirmDelivery(order.id)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-1.5 font-extrabold text-white"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Confirmar Recebimento</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setTicketOrderId((prev) => (prev === order.id ? null : order.id))
                          }
                          className="inline-flex items-center gap-1 text-cultivida-forest/70 hover:text-cultivida-forest"
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          <span>Troca ou Suporte</span>
                        </button>
                      </div>

                      {/* Upload Privado de Comprovante Manual */}
                      {activeProofOrderId === order.id && (
                        <form
                          onSubmit={(e) => handleUploadProof(e, order.id)}
                          className="grid gap-3 rounded-2xl border border-[#1F5C38]/25 bg-emerald-50/40 p-4 text-xs sm:grid-cols-12"
                        >
                          <div className="sm:col-span-5">
                            <input
                              type="file"
                              accept=".pdf,.png,.jpg,.jpeg"
                              onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                              className="w-full rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              value={proofNotes}
                              onChange={(e) => setProofNotes(e.target.value)}
                              placeholder="Observação opcional (ex: banco emissor)"
                              className="w-full rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2.5"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <button
                              type="submit"
                              disabled={busyOrderAction === order.id}
                              className="w-full rounded-xl bg-[#1F5C38] py-2.5 font-extrabold text-white"
                            >
                              Enviar p/ Análise
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Chamado de Troca / Suporte */}
                      {ticketOrderId === order.id && (
                        <form
                          onSubmit={(e) => handleCreateSupportTicket(e, order.id)}
                          className="space-y-3 rounded-2xl border border-cultivida-forest/15 bg-[#F7F3EB]/50 p-4 text-xs"
                        >
                          <div className="grid gap-3 sm:grid-cols-2">
                            <select
                              value={ticketType}
                              onChange={(e) =>
                                setTicketType(
                                  e.target.value as "EXCHANGE" | "DAMAGE" | "DELIVERY_ISSUE" | "GENERAL"
                                )
                              }
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2 font-bold"
                            >
                              <option value="GENERAL">Dúvida Geral</option>
                              <option value="DELIVERY_ISSUE">Atraso / Entrega</option>
                              <option value="EXCHANGE">Solicitação de Troca</option>
                              <option value="DAMAGE">Avaria no Transporte</option>
                            </select>
                            <input
                              type="text"
                              required
                              value={ticketSubject}
                              onChange={(e) => setTicketSubject(e.target.value)}
                              placeholder="Assunto resumido"
                              className="rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2"
                            />
                          </div>
                          <textarea
                            rows={2}
                            required
                            value={ticketDesc}
                            onChange={(e) => setTicketDesc(e.target.value)}
                            placeholder="Descreva como podemos ajudar..."
                            className="w-full rounded-xl border border-cultivida-forest/20 bg-white px-3 py-2"
                          />
                          <button
                            type="submit"
                            className="rounded-full bg-cultivida-forest px-5 py-2 font-extrabold text-white"
                          >
                            Registrar Solicitação
                          </button>
                        </form>
                      )}

                      {/* Linha do Tempo Auditável do Pedido */}
                      {order.timelineEvents.length > 0 && (
                        <div className="border-t border-cultivida-forest/10 pt-3">
                          <p className="text-[10px] font-extrabold uppercase tracking-widest text-cultivida-forest/55">
                            Linha do Tempo do Pedido
                          </p>
                          <ol className="mt-2 space-y-1.5 text-[11px]">
                            {order.timelineEvents.map((ev) => (
                              <li key={ev.id} className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-cultivida-forest">
                                  • {ev.title}
                                  {ev.description ? ` (${ev.description})` : ""}
                                </span>
                                <span className="tabular-nums text-cultivida-forest/55">
                                  {new Date(ev.createdAt).toLocaleString("pt-BR")}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ABA 2: CENTRAL DE NOTIFICAÇÕES */}
          {activeTab === "notificacoes" && (
            <div className="overflow-hidden rounded-3xl border border-cultivida-forest/10 bg-white shadow-card">
              <div className="flex items-center justify-between border-b border-cultivida-forest/10 px-6 py-5">
                <h2 className="font-display text-lg font-extrabold text-cultivida-forest">
                  Central de Notificações Cultivida
                </h2>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/notifications", {
                        method: "PATCH",
                        credentials: "include",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ markAll: true }),
                      });
                      await queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] });
                    }}
                    className="text-xs font-extrabold text-[#1F5C38] underline"
                  >
                    Marcar todas como lidas
                  </button>
                )}
              </div>

              <div className="divide-y divide-cultivida-forest/10">
                {(notificationsQuery.data?.notifications ?? []).length === 0 ? (
                  <p className="p-10 text-center text-xs text-cultivida-forest/65">
                    Nenhuma notificação até o momento.
                  </p>
                ) : (
                  (notificationsQuery.data?.notifications ?? []).map((n) => (
                    <div
                      key={n.id}
                      className={`flex items-start justify-between gap-4 px-6 py-4 text-xs ${
                        n.isRead ? "bg-white" : "bg-emerald-50/50"
                      }`}
                    >
                      <div>
                        <span className="rounded bg-[#1F5C38]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[#1F5C38]">
                          {n.type}
                        </span>
                        <p className="mt-1 font-extrabold text-cultivida-forest">{n.title}</p>
                        <p className="mt-0.5 text-cultivida-forest/75">{n.body}</p>
                      </div>
                      <span className="shrink-0 tabular-nums text-[11px] text-cultivida-forest/55">
                        {new Date(n.createdAt).toLocaleString("pt-BR")}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ABA 3: PERFIL, SENHA & 2FA */}
          {activeTab === "perfil" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <form
                onSubmit={handleUpdateProfile}
                className="space-y-4 rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
              >
                <h2 className="font-display text-lg font-extrabold text-cultivida-forest">
                  Dados Cadastrais
                </h2>
                <div>
                  <label className="block text-xs font-bold uppercase text-cultivida-forest/70">
                    Nome Completo
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-cultivida-forest/70">
                    Telefone / WhatsApp
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                    className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-semibold tabular-nums"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={marketingOptIn}
                    onChange={(e) => setMarketingOptIn(e.target.checked)}
                    className="h-4 w-4 accent-[#1F5C38]"
                  />
                  <span>Receber novidades Cultivida (LGPD opt-in)</span>
                </label>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white"
                >
                  {savingProfile && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Salvar Dados</span>
                </button>
              </form>

              <div className="space-y-6">
                <form
                  onSubmit={handleChangePassword}
                  className="space-y-4 rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
                >
                  <h2 className="font-display text-lg font-extrabold text-cultivida-forest">
                    Alterar Senha (Argon2id)
                  </h2>
                  <input
                    type="password"
                    required
                    placeholder="Senha atual"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-2.5 text-sm"
                  />
                  <input
                    type="password"
                    required
                    placeholder="Nova senha forte (mín. 10 caracteres)"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-2.5 text-sm"
                  />
                  {newPassword.length > 0 && <PasswordStrengthMeter password={newPassword} />}
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="rounded-full bg-cultivida-forest px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white"
                  >
                    Atualizar Senha
                  </button>
                </form>

                <div className="rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-5 w-5 text-[#1F5C38]" />
                      <h2 className="font-display text-lg font-extrabold">2FA TOTP</h2>
                    </div>
                    <span className="rounded-full bg-[#F7F3EB] px-3 py-1 text-[11px] font-extrabold">
                      {user.totpEnabled ? "Ativo" : "Opcional"}
                    </span>
                  </div>
                  {!user.totpEnabled && !totpSetupData && (
                    <button
                      type="button"
                      onClick={handleInitTotp}
                      className="mt-4 rounded-full border border-[#1F5C38] px-5 py-2 text-xs font-extrabold text-[#1F5C38]"
                    >
                      Configurar Autenticador
                    </button>
                  )}
                  {totpSetupData && (
                    <form onSubmit={handleConfirmTotp} className="mt-4 space-y-3">
                      <code className="block break-all rounded-xl bg-[#F7F3EB] p-3 font-mono text-xs font-bold">
                        {totpSetupData.secretBase32}
                      </code>
                      <input
                        type="text"
                        maxLength={6}
                        required
                        value={totpConfirmCode}
                        onChange={(e) => setTotpConfirmCode(e.target.value.replace(/\D+/g, ""))}
                        placeholder="6 dígitos"
                        className="w-full rounded-xl border px-3 py-2 text-center font-mono font-bold"
                      />
                      <button
                        type="submit"
                        className="w-full rounded-full bg-[#1F5C38] py-2.5 text-xs font-extrabold text-white"
                      >
                        Confirmar 2FA
                      </button>
                    </form>
                  )}
                  {backupCodes && (
                    <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs font-bold">
                      {backupCodes.map((c) => (
                        <span key={c} className="rounded bg-emerald-50 p-1 text-center">
                          {c}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ABA 4: ENDEREÇOS */}
          {activeTab === "enderecos" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card">
                <h2 className="font-display text-xl font-extrabold">Meus Endereços</h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddress((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1F5C38] px-5 py-2.5 text-xs font-extrabold text-white"
                >
                  <Plus className="h-4 w-4" />
                  <span>{showNewAddress ? "Fechar" : "Novo Endereço"}</span>
                </button>
              </div>

              {showNewAddress && (
                <form
                  onSubmit={handleSaveNewAddress}
                  className="grid gap-3 rounded-3xl border bg-white p-6 shadow-card sm:grid-cols-6"
                >
                  <input
                    type="text"
                    required
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Identificação"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={addrRecipient}
                    onChange={(e) => setAddrRecipient(e.target.value)}
                    placeholder="Destinatário"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={addrCep}
                    onChange={async (e) => {
                      const fmt = formatCep(e.target.value);
                      setAddrCep(fmt);
                      const clean = stripNonDigits(fmt);
                      if (clean.length === 8) {
                        const r = await fetch(`/api/cep/${clean}`);
                        if (r.ok) {
                          const d = (await r.json()) as Record<string, string>;
                          if (d.street) setAddrStreet(d.street);
                          if (d.neighborhood) setAddrNeighborhood(d.neighborhood);
                          if (d.city) setAddrCity(d.city);
                          if (d.state) setAddrState(d.state);
                        }
                      }
                    }}
                    placeholder="CEP (ViaCEP)"
                    className="rounded-xl border px-3 py-2.5 text-sm font-bold sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={addrStreet}
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder="Logradouro"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-4"
                  />
                  <input
                    type="text"
                    required
                    value={addrNumber}
                    onChange={(e) => setAddrNumber(e.target.value)}
                    placeholder="Número"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    value={addrComplement}
                    onChange={(e) => setAddrComplement(e.target.value)}
                    placeholder="Complemento"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={addrNeighborhood}
                    onChange={(e) => setAddrNeighborhood(e.target.value)}
                    placeholder="Bairro"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={addrCity}
                    onChange={(e) => setAddrCity(e.target.value)}
                    placeholder="Cidade"
                    className="rounded-xl border px-3 py-2.5 text-sm sm:col-span-1"
                  />
                  <input
                    type="text"
                    maxLength={2}
                    required
                    value={addrState}
                    onChange={(e) => setAddrState(e.target.value.toUpperCase())}
                    placeholder="UF"
                    className="rounded-xl border px-3 py-2.5 text-center text-sm font-bold uppercase sm:col-span-1"
                  />
                  <button
                    type="submit"
                    disabled={savingAddress}
                    className="rounded-full bg-[#1F5C38] px-6 py-3 text-xs font-extrabold text-white sm:col-span-2"
                  >
                    Salvar Endereço
                  </button>
                </form>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {(addressesQuery.data?.addresses ?? []).map((addr) => (
                  <div
                    key={addr.id}
                    className="flex flex-col justify-between rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-display font-extrabold">{addr.label}</span>
                        {addr.isDefaultShipping && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                            Padrão
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-xs text-cultivida-forest/75">
                        {addr.street}, {addr.number} • {addr.city}/{addr.state} • CEP{" "}
                        {formatCep(addr.cep)}
                      </p>
                    </div>
                    <div className="mt-4 flex justify-end gap-2">
                      {!addr.isDefaultShipping && (
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch(`/api/account/addresses/${addr.id}`, {
                              method: "PATCH",
                              credentials: "include",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ isDefaultShipping: true }),
                            });
                            await queryClient.invalidateQueries({ queryKey: ["cultivida-addresses"] });
                          }}
                          className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold"
                        >
                          <Star className="h-3 w-3" />
                          <span>Padrão</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/account/addresses/${addr.id}`, {
                            method: "DELETE",
                            credentials: "include",
                          });
                          await queryClient.invalidateQueries({ queryKey: ["cultivida-addresses"] });
                        }}
                        className="p-1.5 text-cultivida-forest/50 hover:text-red-600"
                        aria-label="Remover endereço"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ABA 5: CARTEIRA DE CARTÕES */}
          {activeTab === "cartoes" && <CardWalletManager />}

          {/* ABA 6: AUDITORIA LGPD */}
          {activeTab === "seguranca" && (
            <div className="overflow-hidden rounded-3xl border border-cultivida-forest/10 bg-white shadow-card">
              <div className="border-b border-cultivida-forest/10 px-6 py-5">
                <div className="flex items-center gap-2 text-[#1F5C38]">
                  <Shield className="h-5 w-5" />
                  <h2 className="font-display text-lg font-extrabold text-cultivida-forest">
                    Log de Auditoria de Segurança (LGPD)
                  </h2>
                </div>
              </div>
              <div className="divide-y divide-cultivida-forest/10">
                {(auditQuery.data?.logs ?? []).map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-6 py-3.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      {log.severity === "CRITICAL" ? (
                        <ShieldAlert className="h-4 w-4 text-red-600" />
                      ) : (
                        <ShieldCheck className="h-4 w-4 text-[#1F5C38]" />
                      )}
                      <div>
                        <p className="font-bold text-cultivida-forest">{log.action}</p>
                        <p className="text-[11px] text-cultivida-forest/60">
                          {log.entityType} • IP {log.ipAddress ?? "—"}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-cultivida-forest/60">
                      {new Date(log.createdAt).toLocaleString("pt-BR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
