import React from "react";
import Link from "next/link";
import { ArrowRight, Cog, HeartHandshake, Leaf, MapPin, ShieldCheck } from "lucide-react";
import { getStorefrontCatalog } from "@/lib/catalog/service";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export default async function QuemSomosPage() {
  const catalog = await getStorefrontCatalog();

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader products={catalog.products} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 rounded-[2.5rem] border border-cultivida-forest/10 bg-white p-8 shadow-card lg:grid-cols-12 sm:p-12">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38]/10 px-4 py-1.5 text-xs font-extrabold uppercase tracking-widest text-[#1F5C38]">
              <MapPin className="h-3.5 w-3.5" />
              Garibaldi/RS • Serra Gaúcha
            </span>

            <h1 className="mt-4 font-display text-3xl font-extrabold uppercase leading-tight text-cultivida-forest sm:text-5xl">
              &ldquo;{CULTIVIDA_BRAND.slogan.toUpperCase()}&rdquo;
            </h1>

            <p className="mt-5 text-sm leading-relaxed text-cultivida-forest/80 sm:text-base">
              A <strong>{CULTIVIDA_BRAND.legalName}</strong> nasceu em Garibaldi, na Serra Gaúcha ({CULTIVIDA_BRAND.streetAddress}), da convicção de que alimentação saudável precisa ser limpa, saborosa e honesta. Produzimos cremes de castanhas <strong>sem glúten, sem lactose e 100% livres de conservantes ou aditivos artificiais</strong>.
            </p>

            <p className="mt-4 text-sm leading-relaxed text-cultivida-forest/80 sm:text-base">
              Nosso processo respeita o tempo de cada oleaginosa: utilizamos moinhos de pedra em baixa rotação que refinam a castanha de caju, o amendoim, o coco, o cacau puro e a farinha da casca da uva sem superaquecer as gorduras boas.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/produtos"
                className="inline-flex items-center gap-2 rounded-full bg-[#1F5C38] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-white hover:bg-cultivida-forest"
              >
                <span>Conhecer Nossos Cremes</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/lojista"
                className="inline-flex items-center gap-2 rounded-full border border-[#1F5C38] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#1F5C38] hover:bg-[#1F5C38] hover:text-white"
              >
                <span>Revender Cultivida (B2B)</span>
              </Link>
            </div>
          </div>

          <div className="overflow-hidden rounded-3xl lg:col-span-5">
            <img
              src="/images/cultivida/lifestyle-caju-uva.jpg"
              alt="Cultivida Produtos Naturais Garibaldi/RS"
              className="h-96 w-full object-cover"
            />
          </div>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Cog,
              title: "Moinho de Pedra",
              text: "Granulometria ultrafina em baixa temperatura preservando micronutrientes vivos.",
            },
            {
              icon: Leaf,
              title: "Rótulo 100% Limpo",
              text: "Zero açúcar refinado, zero óleo de palma, zero emulsificantes ou conservantes.",
            },
            {
              icon: ShieldCheck,
              title: "Sem Glúten & Lactose",
              text: "Segurança alimentar e digestibilidade leve para toda a família.",
            },
            {
              icon: HeartHandshake,
              title: "Relações Humanizadas",
              text: "Atendimento próximo direto da nossa fábrica em Garibaldi/RS (CNPJ 45.421.751/0001-10).",
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-3xl border border-cultivida-forest/10 bg-white p-6 shadow-card"
              >
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1F5C38]/10 text-[#1F5C38]">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-4 font-display text-lg font-extrabold text-cultivida-forest">
                  {card.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-cultivida-forest/75">
                  {card.text}
                </p>
              </div>
            );
          })}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
