"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FileUp,
  Loader2,
  ShieldCheck,
  Store,
} from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useToast } from "@/hooks/useToast";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";
import {
  formatCpfOrCnpj,
  formatPhoneBR,
  isValidCNPJ,
  stripNonDigits,
} from "@/lib/validators/cpf-cnpj";

interface B2BDocRecord {
  id: string;
  documentType: "NFE_PDF" | "NFE_XML" | "CNPJ_CARD" | "STATE_REGISTRATION";
  referenceNumber: string | null;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  rejectionReason: string | null;
  createdAt: string;
  storedObject: {
    id: string;
    extension: string;
    sizeBytes: number;
  };
}

export default function LojistaB2BPortalPage() {
  const queryClient = useQueryClient();
  const { authenticated, user } = useAuthSession();
  const { notify } = useToast();

  // Formulário Público de Credenciamento Comercial B2B
  const [companyName, setCompanyName] = useState("");
  const [tradeName, setTradeName] = useState("");
  const [cnpj, setCnpj] = useState("");
  const [stateRegistration, setStateRegistration] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("RS");
  const [businessSegment, setBusinessSegment] = useState("Empório de Produtos Naturais");
  const [estimatedMonthlyJars, setEstimatedMonthlyJars] = useState(48);
  const [message, setMessage] = useState("");
  const [submittingLead, setSubmittingLead] = useState(false);

  // Upload seguro B2B (exclusivo B2B_RESELLER / ADMIN)
  const [docType, setDocType] = useState<B2BDocRecord["documentType"]>("CNPJ_CARD");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const canUploadB2BDocs =
    authenticated &&
    (user?.role === "B2B_RESELLER" || user?.role === "ADMIN" || user?.role === "OPERATOR");

  const docsQuery = useQuery<{ documents: B2BDocRecord[] }>({
    queryKey: ["cultivida-b2b-docs"],
    enabled: canUploadB2BDocs,
    queryFn: async () => {
      const res = await fetch("/api/b2b/documents", { credentials: "include" });
      if (!res.ok) return { documents: [] };
      return (await res.json()) as { documents: B2BDocRecord[] };
    },
  });

  const cnpjValid = isValidCNPJ(cnpj);

  const handleSubmitB2BInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cnpjValid) {
      notify({
        title: "CNPJ inválido",
        description: "Verifique os 14 dígitos do CNPJ (validação Módulo 11).",
        tone: "error",
      });
      return;
    }

    setSubmittingLead(true);
    try {
      const res = await fetch("/api/b2b/inquiries", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName,
          tradeName,
          cnpj: stripNonDigits(cnpj),
          stateRegistration,
          contactName,
          email,
          whatsapp: stripNonDigits(whatsapp),
          city,
          state: state.toUpperCase(),
          businessSegment,
          estimatedMonthlyJars,
          message,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha ao enviar solicitação B2B.");

      setCompanyName("");
      setTradeName("");
      setCnpj("");
      setMessage("");
      notify({
        title: "Solicitação B2B registrada!",
        description: data.message,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Erro no envio B2B",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setSubmittingLead(false);
    }
  };

  const handleUploadB2BDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      notify({ title: "Selecione um arquivo", tone: "error" });
      return;
    }

    setUploadingDoc(true);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("documentType", docType);
      if (referenceNumber) fd.append("referenceNumber", referenceNumber);

      const res = await fetch("/api/b2b/documents", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Falha na validação do documento.");

      setSelectedFile(null);
      setReferenceNumber("");
      await queryClient.invalidateQueries({ queryKey: ["cultivida-b2b-docs"] });
      await queryClient.invalidateQueries({ queryKey: ["cultivida-notifications"] });
      notify({
        title: "Documento enviado para revisão!",
        description: data.message,
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Upload bloqueado",
        description: err instanceof Error ? err.message : "Verifique o formato e tamanho (máx 5 MB).",
        tone: "error",
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleOpenPresignedObject = async (objectId: string) => {
    try {
      const res = await fetch(`/api/uploads/${objectId}/presign`, {
        credentials: "include",
      });
      const data = (await res.json()) as { presignedUrl?: string; error?: string };
      if (!res.ok || !data.presignedUrl) {
        throw new Error(data.error ?? "Não autorizado.");
      }
      window.open(data.presignedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      notify({
        title: "Acesso negado",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-12 sm:px-6 lg:px-8">
        {/* Hero B2B */}
        <div className="rounded-[2.5rem] bg-[#163A24] p-8 text-white shadow-card sm:p-12">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-400/20 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-emerald-200">
            <Store className="h-4 w-4" />
            Canal Oficial B2B • {CULTIVIDA_BRAND.legalName}
          </span>
          <h1 className="mt-4 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
            OI, LOJISTA! LEVE A CULTIVIDA PARA A SUA PRATELEIRA.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-50/85 sm:text-base">
            Condições comerciais direto da fábrica em Garibaldi/RS para empórios naturais, mercados, farmácias, cafeterias e distribuidores em todo o Brasil.
          </p>
        </div>

        {/* Cofre Documental Exclusivo para Revendedores Autenticados (B2B_RESELLER) */}
        {canUploadB2BDocs ? (
          <section className="rounded-[2.25rem] border border-[#1F5C38]/25 bg-white p-8 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cultivida-forest/10 pb-5">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#1F5C38]">
                  <ShieldCheck className="h-4 w-4" />
                  Portal do Revendedor Homologado ({user?.role})
                </span>
                <h2 className="mt-1 font-display text-2xl font-extrabold text-cultivida-forest">
                  Envio Seguro de NF (PDF/XML), Cartão CNPJ & Inscrição Estadual
                </h2>
                <p className="text-xs text-cultivida-forest/70">
                  Arquivos validados por magic bytes (máx. 5 MB), isolados em Object Storage privado e entregues via Presigned URL temporária.
                </p>
              </div>
            </div>

            <form onSubmit={handleUploadB2BDoc} className="mt-6 grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Tipo de Documento Fiscal
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as B2BDocRecord["documentType"])}
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/70 px-4 py-3 text-xs font-bold"
                >
                  <option value="CNPJ_CARD">Cartão CNPJ (PDF / PNG / JPG)</option>
                  <option value="STATE_REGISTRATION">Inscrição Estadual (PDF / PNG / JPG)</option>
                  <option value="NFE_PDF">Nota Fiscal DANFE (PDF)</option>
                  <option value="NFE_XML">Nota Fiscal Eletrônica (XML NFe)</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Nº Referência / NFe (Opcional)
                </label>
                <input
                  type="text"
                  value={referenceNumber}
                  onChange={(e) => setReferenceNumber(e.target.value)}
                  placeholder="Ex: NFe 000482"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/70 px-4 py-3 text-xs font-semibold"
                />
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Arquivo (Máx. 5 MB)
                </label>
                <input
                  type="file"
                  accept=".pdf,.xml,.png,.jpg,.jpeg"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/70 px-3 py-2.5 text-xs"
                />
              </div>

              <div className="sm:col-span-12">
                <button
                  type="submit"
                  disabled={uploadingDoc}
                  className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-cultivida-forest disabled:opacity-60"
                >
                  {uploadingDoc ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileUp className="h-4 w-4" />
                  )}
                  <span>Enviar Documento ao Cofre Privado</span>
                </button>
              </div>
            </form>

            {/* Lista de Documentos B2B Enviados */}
            <div className="mt-8 space-y-3">
              {(docsQuery.data?.documents ?? []).map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cultivida-forest/10 bg-[#F7F3EB]/50 p-4 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <FileCheck2 className="h-5 w-5 text-[#1F5C38]" />
                    <div>
                      <p className="font-extrabold text-cultivida-forest">
                        {doc.documentType} {doc.referenceNumber ? `• ${doc.referenceNumber}` : ""}
                      </p>
                      <p className="text-[11px] text-cultivida-forest/65">
                        {doc.storedObject.extension.toUpperCase()} •{" "}
                        {Math.round(doc.storedObject.sizeBytes / 1024)} KB •{" "}
                        {new Date(doc.createdAt).toLocaleString("pt-BR")}
                      </p>
                      {doc.rejectionReason && (
                        <p className="mt-1 font-bold text-red-700">
                          Motivo da recusa: {doc.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`rounded-full px-3 py-1 text-[11px] font-extrabold ${
                        doc.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-900"
                          : doc.status === "REJECTED"
                          ? "bg-red-100 text-red-900"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {doc.status}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenPresignedObject(doc.storedObject.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-cultivida-forest/20 bg-white px-3 py-1.5 text-[11px] font-bold hover:border-[#1F5C38]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Baixar (URL 120s)</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <div className="rounded-3xl border border-[#1F5C38]/20 bg-white p-6 text-xs text-cultivida-forest shadow-sm">
            Já possui conta de revendedor B2B homologado para envio de NF (XML/PDF) e Cartão CNPJ?{" "}
            <Link href="/login?redirect=/lojista" className="font-extrabold text-[#1F5C38] underline">
              Acesse sua conta B2B aqui
            </Link>{" "}
            ou cadastre seu CNPJ abaixo.
          </div>
        )}

        {/* Formulário de Solicitação Comercial B2B */}
        <form
          onSubmit={handleSubmitB2BInquiry}
          className="space-y-6 rounded-[2.25rem] border border-cultivida-forest/10 bg-white p-8 shadow-card sm:p-10"
        >
          <div>
            <h2 className="font-display text-2xl font-extrabold text-cultivida-forest">
              Solicitar Tabela Comercial & Credenciamento B2B
            </h2>
            <p className="mt-1 text-xs text-cultivida-forest/70">
              Preencha os dados da sua empresa para atendimento prioritário pelo time comercial de Garibaldi/RS.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Razão Social
              </label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Ex: Empório Vida Natural Ltda"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Nome Fantasia
              </label>
              <input
                type="text"
                value={tradeName}
                onChange={(e) => setTradeName(e.target.value)}
                placeholder="Ex: Empório Natural"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  CNPJ
                </label>
                {cnpjValid && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1F5C38]">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    CNPJ válido
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                value={cnpj}
                onChange={(e) => setCnpj(formatCpfOrCnpj(e.target.value))}
                placeholder="00.000.000/0001-00"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-bold tabular-nums"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Inscrição Estadual (ou ISENTO)
              </label>
              <input
                type="text"
                value={stateRegistration}
                onChange={(e) => setStateRegistration(e.target.value)}
                placeholder="Ex: 053/0012345"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Responsável Comercial
              </label>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                E-mail Comercial
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                WhatsApp com DDD
              </label>
              <input
                type="tel"
                required
                value={whatsapp}
                onChange={(e) => setWhatsapp(formatPhoneBR(e.target.value))}
                placeholder="(54) 99999-9999"
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-semibold tabular-nums"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Cidade
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  UF
                </label>
                <input
                  type="text"
                  maxLength={2}
                  required
                  value={state}
                  onChange={(e) => setState(e.target.value.toUpperCase())}
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-center text-sm font-bold uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Segmento da Loja
              </label>
              <select
                value={businessSegment}
                onChange={(e) => setBusinessSegment(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              >
                <option>Empório de Produtos Naturais</option>
                <option>Supermercado / Mercearia Gourmet</option>
                <option>Loja de Suplementos & Saúde</option>
                <option>Farmácia / Manipulação</option>
                <option>Cafeteria / Padaria Artesanal</option>
                <option>Distribuidor Regional</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Volume Estimado Mensal (Potes)
              </label>
              <input
                type="number"
                min={12}
                max={10000}
                required
                value={estimatedMonthlyJars}
                onChange={(e) => setEstimatedMonthlyJars(Number(e.target.value))}
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm font-bold tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
              Observações Comerciais (Opcional)
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Conte um pouco sobre sua loja e sabores de maior interesse..."
              className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submittingLead}
            className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38] px-8 py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-forest disabled:opacity-60"
          >
            {submittingLead && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Enviar Solicitação Comercial B2B</span>
          </button>
        </form>
      </main>

      <SiteFooter />
    </div>
  );
}
