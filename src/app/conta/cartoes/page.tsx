"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CardWalletManager } from "@/components/cards/CardWalletManager";

export default function AccountCardsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-cultivida-linen">
      <SiteHeader />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6">
          <Link
            href="/conta"
            className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-cultivida-botanical hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar ao Painel da Conta</span>
          </Link>
        </div>

        <CardWalletManager />
      </main>

      <SiteFooter />
    </div>
  );
}
