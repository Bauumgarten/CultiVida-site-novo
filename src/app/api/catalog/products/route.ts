import { type NextRequest } from "next/server";
import { getStorefrontCatalog } from "@/lib/catalog/service";
import { secureJsonResponse } from "@/lib/security/session";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const category = searchParams.get("category")?.trim().toLowerCase() || null;
  const goal = searchParams.get("goal")?.trim().toLowerCase() || null;
  const query = searchParams.get("q")?.trim().toLowerCase() || null;

  const catalog = await getStorefrontCatalog();

  const filteredProducts = catalog.products.filter((product) => {
    if (category && product.categorySlug.toLowerCase() !== category) {
      return false;
    }
    if (goal && !product.goalSlugs.some((g) => g.toLowerCase() === goal)) {
      return false;
    }
    if (query) {
      const haystack = `${product.name} ${product.subtitle} ${product.shortDescription} ${product.categoryName}`.toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return secureJsonResponse({
    categories: catalog.categories,
    goals: catalog.goals,
    products: filteredProducts,
    total: filteredProducts.length,
  });
}
