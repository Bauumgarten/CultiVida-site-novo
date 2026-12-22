"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  FileUp,
  Loader2,
  PackageCheck,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useToast } from "@/hooks/useToast";
import { formatBRL } from "@/lib/catalog/service";
import { formatCep } from "@/lib/validators/cpf-cnpj";

interface OperationalOrder {
  id: string;
  orderNumber: string;
  status: string;
  proofStatus: string;
  totalInCents: number;
  shippingService: string;
  carrierName: string | null;
  trackingCode: string | null;
  invoiceObjectId: string | null;
  shippingAddressSnapshot: Record<string, string>;
  createdAt: string;
  user: {
    fullName: string;
    email: string;
    role: string;
  };
  items: Array<{
    id: string;
    productNameSnapshot: string;
    variantLabelSnapshot: string;
    quantity: number;
  }>;
  paymentProofs: Array<{
    id: string;
    status: string;
    notes: string | null;
    storedObject: {
      id: string;
      extension: string;
      sizeBytes: number;
    };
  }>;
  addressChangeRequests: Array<{
    id: string;
    shippingDeltaInCents: number;
    requestedAddressSnapshot: Record<string, string>;
  }>;
}

interface OperationalB2BDoc {
  id: string;
  documentType: string;
  referenceNumber: string | null;
  status: string;
  createdAt: string;
  uploadedBy: {
    fullName: string;
    email: string;
  };
  storedObject: {
    id: string;
    extension: string;
    sizeBytes: number;
  };
}

export default function OperationalExpeditionDashboardPage() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  const { notify } = useToast();

  const [carrierInputs, setCarrierInputs] = useState<Record<string, string>>({});
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [invoiceFiles, setInvoiceFiles] = useState<Record<string, File | null>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const opsQuery = useQuery<{
    orders: OperationalOrder[];
    b2bDocuments: OperationalB2BDoc[];
  }>({
    queryKey: ["cultivida-ops-dashboard"],
    queryFn: async () => {
      const res = await fetch("/api/operations/orders", { credentials: "include" });
      if (!res.ok) throw new Error("Acesso restrito a OPERATOR / ADMIN.");
      return (await res.json()) as {
        orders: OperationalOrder[];
        b2bDocuments: OperationalB2BDoc[];
      };
    },
  });

  const openPresigned = async (objectId: string) => {
    const res = await fetch(`/api/uploads/${objectId}/presign`, { credentials: "include" });
    const data = (await res.json()) as { presignedUrl?: string; error?: string };
    if (res.ok && data.presignedUrl) {
      window.open(data.presignedUrl, "_blank", "noopener,noreferrer");
    } else {
      notify({ title: data.error ?? "Erro ao gerar URL pré-assinada", tone: "error" });
    }
  };

  const runFulfillAction = async (
    orderId: string,
    payload: Record<string, unknown>
  ) => {
    setBusyId(orderId);
    try {
      const res = await fetch(`/api/operations/orders/${orderId}/fulfill`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha na ação operacional.");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-ops-dashboard"] });
      notify({ title: data.message ?? "Ação executada!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro operacional",
        description: err instanceof Error ? err.message : "Verifique os campos.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAttachOrderInvoice = async (orderId: string) => {
    const f = invoiceFiles[orderId];
    if (!f) {
      notify({ title: "Selecione o PDF ou XML da Nota Fiscal", tone: "error" });
      return;
    }
    setBusyId(orderId);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const res = await fetch(`/api/operations/orders/${orderId}/invoice`, {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao anexar NF.");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-ops-dashboard"] });
      notify({ title: data.message ?? "NF anexada!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro no upload da NF",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewB2BDoc = async (docId: string, decision: "APPROVED" | "REJECTED") => {
    setBusyId(docId);
    try {
      const res = await fetch(`/api/operations/b2b-documents/${docId}/review`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          ...(decision === "REJECTED"
            ? { rejectionReason: rejectReasons[docId] || "Documento ilegível ou divergente." }
            : {}),
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha na revisão.");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-ops-dashboard"] });
      notify({ title: data.message ?? "Documento B2B revisado!", tone: "success" });
    } catch (err) {
      notify({
        title: "Erro",
        description: err instanceof Error ? err.message : "Informe o motivo da recusa.",
        tone: "error",
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-10 px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-[2.25rem] bg-[#163A24] p-8 text-white shadow-card">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-amber-300">
            <ShieldCheck className="h-4 w-4" />
            <span>Ambiente Restrito RBAC ({user?.role}) • Garibaldi/RS</span>
          </div>
          <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight">
            PAINEL OPERACIONAL & EXPEDIÇÃO CULTIVIDA
          </h1>
          <p className="mt-1 text-xs text-emerald-100/80">
            Fila de compras pagas, conferência de comprovantes/documentos B2B via Presigned URLs e despacho com AuditLog.
          </p>
        </div>

        {/* 1. Fila de Pedidos & Expedição */}
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-cultivida-forest">
            <PackageCheck className="h-5 w-5 text-[#1F5C38]" />
            <span>Fila de Pedidos, Comprovantes & Despacho</span>
          </h2>

          {opsQuery.isLoading ? (
            <div className="h-48 animate-pulse rounded-3xl bg-white" />
          ) : (opsQuery.data?.orders ?? []).length === 0 ? (
            <div className="rounded-3xl bg-white p-8 text-center text-xs text-cultivida-forest/65">
              Nenhum pedido na fila operacional no momento.
            </div>
          ) : (
            (opsQuery.data?.orders ?? []).map((order) => (
              <div
                key={order.id}
                className="space-y-4 rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cultivida-forest/10 pb-3">
                  <div>
                    <span className="font-mono text-xs font-extrabold text-[#1F5C38]">
                      #{order.orderNumber}
                    </span>
                    <p className="text-xs font-bold text-cultivida-forest">
                      {order.user.fullName} ({order.user.email})
                    </p>
                    <p className="text-[11px] text-cultivida-forest/65">
                      Destino: {order.shippingAddressSnapshot.city}/{order.shippingAddressSnapshot.state} • CEP{" "}
                      {formatCep(order.shippingAddressSnapshot.cep ?? "")}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-[#F7F3EB] px-3.5 py-1 font-mono text-xs font-extrabold text-cultivida-forest">
                      {order.status}
                    </span>
                    <span className="font-display text-lg font-extrabold tabular-nums">
                      {formatBRL(order.totalInCents)}
                    </span>
                  </div>
                </div>

                {/* Revisão de Comprovante Manual */}
                {order.paymentProofs.some((p) => p.status === "PENDING_REVIEW") && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs">
                    <div>
                      <p className="font-extrabold text-amber-950">
                        Comprovante Manual Aguardando Revisão (PENDING_REVIEW)
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          openPresigned(order.paymentProofs[0]!.storedObject.id)
                        }
                        className="mt-1 inline-flex items-center gap-1 font-bold text-[#1F5C38] underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Abrir Comprovante Privado (Presigned URL 120s)
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        placeholder="Motivo se recusar"
                        value={rejectReasons[order.id] ?? ""}
                        onChange={(e) =>
                          setRejectReasons((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="rounded-xl border bg-white px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() =>
                          runFulfillAction(order.id, { action: "APPROVE_PROOF" })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-[#1F5C38] px-4 py-2 font-extrabold text-white"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Aprovar Pagamento</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === order.id}
                        onClick={() =>
                          runFulfillAction(order.id, {
                            action: "REJECT_PROOF",
                            reason:
                              rejectReasons[order.id] || "Comprovante ilegível ou valor divergente.",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-red-600 px-4 py-2 font-extrabold text-white"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Recusar</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Revisão de Mudança de Endereço com Diferença de Faixa */}
                {order.addressChangeRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-blue-950">
                        Solicitação de Troca de Endereço (Diferença frete:{" "}
                        {formatBRL(req.shippingDeltaInCents)})
                      </p>
                      <p className="text-blue-900">
                        Novo destino: {req.requestedAddressSnapshot.street},{" "}
                        {req.requestedAddressSnapshot.number} — {req.requestedAddressSnapshot.city}/
                        {req.requestedAddressSnapshot.state} ({req.requestedAddressSnapshot.cep})
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          runFulfillAction(order.id, {
                            action: "APPROVE_ADDRESS_CHANGE",
                            addressRequestId: req.id,
                          })
                        }
                        className="rounded-full bg-[#1F5C38] px-4 py-1.5 font-extrabold text-white"
                      >
                        Aprovar Endereço
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          runFulfillAction(order.id, {
                            action: "REJECT_ADDRESS_CHANGE",
                            addressRequestId: req.id,
                            reason: "Mudança de faixa regional não coberta.",
                          })
                        }
                        className="rounded-full bg-red-600 px-4 py-1.5 font-extrabold text-white"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                ))}

                {/* Fluxo de Separação, Anexo de NF e "Marcar como enviado" */}
                {(order.status === "PAID" || order.status === "PREPARING_SHIPMENT") && (
                  <div className="grid items-end gap-3 rounded-2xl bg-[#F7F3EB]/80 p-4 text-xs sm:grid-cols-12">
                    {order.status === "PAID" && (
                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() =>
                            runFulfillAction(order.id, { action: "START_PREPARING" })
                          }
                          className="w-full rounded-xl bg-blue-700 px-4 py-2.5 font-extrabold text-white"
                        >
                          1. Iniciar Separação
                        </button>
                      </div>
                    )}

                    <div className="sm:col-span-4">
                      <label className="block text-[10px] font-bold uppercase text-cultivida-forest/70">
                        Anexar NF Privada (PDF/XML)
                      </label>
                      <div className="mt-1 flex gap-1.5">
                        <input
                          type="file"
                          accept=".pdf,.xml"
                          onChange={(e) =>
                            setInvoiceFiles((prev) => ({
                              ...prev,
                              [order.id]: e.target.files?.[0] ?? null,
                            }))
                          }
                          className="w-full rounded-xl border bg-white px-2 py-1.5 text-[11px]"
                        />
                        <button
                          type="button"
                          onClick={() => handleAttachOrderInvoice(order.id)}
                          className="rounded-xl bg-cultivida-forest px-3 py-1.5 font-bold text-white"
                        >
                          <FileUp className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-bold uppercase text-cultivida-forest/70">
                        Transportadora
                      </label>
                      <input
                        type="text"
                        placeholder="Correios / Jadlog"
                        value={carrierInputs[order.id] ?? ""}
                        onChange={(e) =>
                          setCarrierInputs((prev) => ({
                            ...prev,
                            [order.id]: e.target.value,
                          }))
                        }
                        className="mt-1 w-full rounded-xl border bg-white px-3 py-2"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <label className="block text-[10px] font-bold uppercase text-cultivida-forest/70">
                        Código de Rastreio
                      </label>
                      <div className="mt-1 flex gap-1.5">
                        <input
                          type="text"
                          placeholder="BR123456789RS"
                          value={trackingInputs[order.id] ?? ""}
                          onChange={(e) =>
                            setTrackingInputs((prev) => ({
                              ...prev,
                              [order.id]: e.target.value.toUpperCase(),
                            }))
                          }
                          className="w-full rounded-xl border bg-white px-3 py-2 font-mono font-bold"
                        />
                        <button
                          type="button"
                          disabled={busyId === order.id}
                          onClick={() =>
                            runFulfillAction(order.id, {
                              action: "MARK_SHIPPED",
                              carrierName: carrierInputs[order.id] || "Expresso Cultivida RS",
                              trackingCode: trackingInputs[order.id] || "",
                            })
                          }
                          className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#1F5C38] px-4 py-2 font-extrabold text-white"
                        >
                          {busyId === order.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Truck className="h-4 w-4" />
                          )}
                          <span>Marcar como enviado</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* 2. Revisão de Documentos Fiscais B2B ("Oi, Lojista!") */}
        <section className="space-y-4">
          <h2 className="font-display text-xl font-extrabold text-cultivida-forest">
            Homologação Documental B2B (&ldquo;Oi, Lojista!&rdquo;)
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            {(opsQuery.data?.b2bDocuments ?? []).map((doc) => (
              <div
                key={doc.id}
                className="space-y-3 rounded-3xl border border-cultivida-forest/10 bg-white p-5 text-xs shadow-card"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-extrabold text-cultivida-forest">
                      {doc.documentType} {doc.referenceNumber ? `• ${doc.referenceNumber}` : ""}
                    </p>
                    <p className="text-cultivida-forest/65">
                      {doc.uploadedBy.fullName} ({doc.uploadedBy.email})
                    </p>
                  </div>
                  <span className="rounded-full bg-[#F7F3EB] px-3 py-1 font-extrabold">
                    {doc.status}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openPresigned(doc.storedObject.id)}
                  className="inline-flex items-center gap-1 font-extrabold text-[#1F5C38] underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Visualizar Arquivo Privado ({doc.storedObject.extension.toUpperCase()})
                </button>

                {doc.status === "PENDING_REVIEW" && (
                  <div className="flex flex-wrap gap-2 pt-2">
                    <input
                      type="text"
                      placeholder="Motivo se recusar"
                      value={rejectReasons[doc.id] ?? ""}
                      onChange={(e) =>
                        setRejectReasons((prev) => ({ ...prev, [doc.id]: e.target.value }))
                      }
                      className="flex-1 rounded-xl border px-3 py-1.5"
                    />
                    <button
                      type="button"
                      onClick={() => handleReviewB2BDoc(doc.id, "APPROVED")}
                      className="rounded-full bg-[#1F5C38] px-4 py-1.5 font-extrabold text-white"
                    >
                      Aprovar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewB2BDoc(doc.id, "REJECTED")}
                      className="rounded-full bg-red-600 px-4 py-1.5 font-extrabold text-white"
                    >
                      Rejeitar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
