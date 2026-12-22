"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

function VerifyEmailInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [state, setState] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState<string>(
    token ? "Validando token criptográfico..." : "Token de verificação ausente na URL."
  );

  useEffect(() => {
    if (!token) return;

    let active = true;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = (await res.json()) as { message?: string; error?: string };
        if (!active) return;
        if (res.ok) {
          setState("success");
          setMessage(data.message ?? "E-mail confirmado com sucesso!");
        } else {
          setState("error");
          setMessage(data.error ?? "Token inválido ou expirado.");
        }
      })
      .catch(() => {
        if (!active) return;
        setState("error");
        setMessage("Não foi possível validar o token no momento.");
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-cultivida-forest/10 bg-white p-8 text-center shadow-card">
      {state === "loading" && (
        <Loader2 className="mx-auto h-12 w-12 animate-spin text-cultivida-botanical" />
      )}
      {state === "success" && (
        <CheckCircle2 className="mx-auto h-12 w-12 text-cultivida-botanical" />
      )}
      {state === "error" && <XCircle className="mx-auto h-12 w-12 text-red-500" />}

      <h1 className="mt-4 font-display text-2xl font-extrabold text-cultivida-forest">
        Verificação de E-mail
      </h1>
      <p className="mt-2 text-sm text-cultivida-forest/75">{message}</p>

      <Link
        href="/conta"
        className="mt-6 inline-flex rounded-full bg-cultivida-botanical px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-cultivida-forest"
      >
        Ir para Minha Conta
      </Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cultivida-linen">
      <SiteHeader />
      <main className="flex flex-1 items-center justify-center px-4 py-16">
        <Suspense fallback={<div className="h-60 w-full max-w-md animate-pulse rounded-3xl bg-white" />}>
          <VerifyEmailInner />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
