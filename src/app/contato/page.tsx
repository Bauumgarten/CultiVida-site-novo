"use client";

import React, { useState } from "react";
import { Loader2, Mail, MapPin, MessageCircle, Send } from "lucide-react";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useToast } from "@/hooks/useToast";
import { formatPhoneBR } from "@/lib/validators/cpf-cnpj";

export default function ContatoPage() {
  const { notify } = useToast();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, phone, subject, message }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Erro ao enviar mensagem.");

      setFullName("");
      setEmail("");
      setPhone("");
      setSubject("");
      setMessage("");
      notify({
        title: "Mensagem enviada!",
        description: data.message ?? "Nossa equipe em Garibaldi/RS responderá em breve.",
        tone: "success",
      });
    } catch (err) {
      notify({
        title: "Atenção",
        description: err instanceof Error ? err.message : "Tente novamente.",
        tone: "error",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Informações Oficiais Garibaldi/RS */}
          <div className="rounded-[2.25rem] bg-[#1F5C38] p-8 text-white shadow-card lg:col-span-5 sm:p-10">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-200">
              Atendimento Cultivida
            </span>
            <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight">
              FALE CONOSCO
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-emerald-50/85">
              Estamos em Garibaldi, na Serra Gaúcha, prontos para atender consumidores, nutricionistas e lojistas parceiros.
            </p>

            <div className="mt-8 space-y-5 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div>
                  <p className="font-extrabold">Fábrica & Sede</p>
                  <p className="text-xs text-emerald-50/85">{CULTIVIDA_BRAND.fullAddress}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-emerald-200/80">
                    CNPJ {CULTIVIDA_BRAND.cnpj}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <MessageCircle className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div>
                  <p className="font-extrabold">WhatsApp Comercial</p>
                  <a
                    href={CULTIVIDA_BRAND.whatsappLink}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs underline hover:text-emerald-200"
                  >
                    {CULTIVIDA_BRAND.whatsappDisplay}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-emerald-300" />
                <div>
                  <p className="font-extrabold">E-mail Oficial</p>
                  <a
                    href={`mailto:${CULTIVIDA_BRAND.email}`}
                    className="text-xs underline hover:text-emerald-200"
                  >
                    {CULTIVIDA_BRAND.email}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Formulário */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-[2.25rem] border border-cultivida-forest/10 bg-white p-8 shadow-card lg:col-span-7 sm:p-10"
          >
            <h2 className="font-display text-xl font-extrabold text-cultivida-forest">
              Envie sua mensagem
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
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
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  E-mail
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Telefone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                  placeholder="(54) 99999-9999"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                  Assunto
                </label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Dúvida sobre produtos / pedido"
                  className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-cultivida-forest/75">
                Mensagem
              </label>
              <textarea
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-[#F7F3EB]/60 px-4 py-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38] px-8 py-4 text-xs font-extrabold uppercase tracking-wider text-white transition hover:bg-cultivida-forest disabled:opacity-60"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              <span>Enviar Mensagem</span>
            </button>
          </form>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
