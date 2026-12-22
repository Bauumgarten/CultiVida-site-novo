import React from "react";
import { getStorefrontCatalog } from "@/lib/catalog/service";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ProductCatalogCard } from "@/components/home/DailyCatalogGrid";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";

export const dynamic = "force-dynamic";

export default async function ProdutosPage() {
  const catalog = await getStorefrontCatalog();

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader products={catalog.products} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-[2.25rem] bg-[#1F5C38] p-8 text-white shadow-card sm:p-12">
          <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-200">
            {CULTIVIDA_BRAND.legalName} • Garibaldi/RS
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
            NOSSOS PRODUTOS
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-50/90 sm:text-base">
            Cremes de castanhas artesanais sem glúten, sem lactose e livres de conservantes ou aditivos artificiais. Aproveite <strong>3% OFF no Pix</strong> ou parcele em <strong>até 3x sem juros</strong>.
          </p>
        </div>

        <div className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.products.map((prod) => (
            <ProductCatalogCard key={prod.id} product={prod} />
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
