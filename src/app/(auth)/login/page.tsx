"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2, Lock, ShieldCheck } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useToast } from "@/hooks/useToast";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = searchParams.get("redirect") || "/conta";

  const { invalidateSession } = useAuthSession();
  const { notify } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(requiresTwoFactor && totpCode ? { totpCode } : {}),
        }),
      });

      const data = (await res.json()) as {
        message?: string;
        error?: string;
        requiresTwoFactor?: boolean;
      };

      if (res.status === 202 && data.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        notify({
          title: "Verificação 2FA solicitada",
          description: "Digite o código de 6 dígitos do seu app autenticador.",
          tone: "info",
        });
        return;
      }

      if (!res.ok) {
        setErrorMessage(data.error ?? "Não foi possível entrar na sua conta.");
        return;
      }

      await invalidateSession();
      notify({
        title: "Sessão iniciada com segurança!",
        tone: "success",
      });

      const safeDestination = redirectTarget.startsWith("/") ? redirectTarget : "/conta";
      router.push(safeDestination);
    } catch {
      setErrorMessage("Erro de comunicação ao autenticar. Verifique a conexão com o banco.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md overflow-hidden rounded-[2rem] border border-cultivida-forest/10 bg-white shadow-card">
      <div className="bg-cultivida-forest px-7 py-8 text-white">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-300">
          <ShieldCheck className="h-4 w-4" />
          <span>Acesso Seguro CultiVida</span>
        </div>
        <h1 className="mt-2 font-display text-2xl font-extrabold uppercase tracking-tight">
          ENTRAR NA SUA CONTA
        </h1>
        <p className="mt-1 text-xs text-cultivida-linen/75">
          Acesse seus pedidos, endereços e carteira tokenizada Mercado Pago.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 p-7">
        {errorMessage && (
          <div
            role="alert"
            className="rounded-2xl border border-red-300 bg-red-50 p-3.5 text-xs font-semibold text-red-900"
          >
            {errorMessage}
          </div>
        )}

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
            E-mail Cadastrado
          </label>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="voce@exemplo.com.br"
            className="mt-1.5 w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-cultivida-forest/75">
            Senha
          </label>
          <div className="relative mt-1.5">
            <input
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha CultiVida"
              className="w-full rounded-2xl border border-cultivida-forest/20 bg-cultivida-linen/50 px-4 py-3 pr-11 text-sm font-medium focus:border-cultivida-botanical focus:bg-white focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              className="absolute right-3.5 top-3 text-cultivida-forest/60 hover:text-cultivida-forest"
            >
              {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {requiresTwoFactor && (
          <div className="rounded-2xl border border-cultivida-botanical/30 bg-cultivida-sage/45 p-4">
            <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-forest">
              <KeyRound className="h-4 w-4 text-cultivida-botanical" />
              <span>Código Autenticador 2FA (6 dígitos)</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              autoFocus
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value.replace(/\D+/g, "").slice(0, 6))}
              placeholder="000000"
              className="mt-2 w-full rounded-xl border border-cultivida-forest/20 bg-white px-4 py-2.5 text-center font-mono text-lg font-extrabold tracking-widest tabular-nums focus:border-cultivida-botanical focus:outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-full bg-cultivida-botanical px-6 py-4 text-xs font-extrabold uppercase tracking-wider text-white shadow-md transition hover:bg-cultivida-forest disabled:opacity-60 sm:text-sm"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Autenticando...</span>
            </>
          ) : (
            <>
              <Lock className="h-4 w-4" />
              <span>{requiresTwoFactor ? "Confirmar Código 2FA" : "Entrar com Segurança"}</span>
            </>
          )}
        </button>

        <p className="pt-2 text-center text-xs text-cultivida-forest/70">
          Ainda não faz parte da CultiVida?{" "}
          <Link href="/cadastro" className="font-extrabold text-cultivida-botanical underline">
            Abrir minha conta gratuita
          </Link>
        </p>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cultivida-linen">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-14">
        <Suspense fallback={<div className="h-96 w-full max-w-md animate-pulse rounded-3xl bg-white" />}>
          <LoginFormContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
