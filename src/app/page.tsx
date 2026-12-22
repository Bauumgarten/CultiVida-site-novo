import React from "react";
import { getStorefrontCatalog } from "@/lib/catalog/service";
import { CultiVidaStorefront } from "@/components/home/CultiVidaStorefront";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const catalog = await getStorefrontCatalog();
  return <CultiVidaStorefront catalog={catalog} />;
}
