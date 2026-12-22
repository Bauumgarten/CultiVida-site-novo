import React from "react";
import { BookOpen, Clock } from "lucide-react";
import { getPublishedBlogPosts, getStorefrontCatalog } from "@/lib/catalog/service";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export const dynamic = "force-dynamic";

export default async function BlogPage() {
  const [catalog, posts] = await Promise.all([
    getStorefrontCatalog(),
    getPublishedBlogPosts(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F3EB]">
      <SiteHeader products={catalog.products} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <div className="rounded-[2.25rem] bg-[#163A24] p-8 text-white shadow-card sm:p-12">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-emerald-300">
            <BookOpen className="h-4 w-4" />
            Conteúdo & Nutrição Limpa
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold uppercase tracking-tight sm:text-5xl">
            BLOG CULTIVIDA
          </h1>
          <p className="mt-3 max-w-2xl text-sm text-emerald-50/85 sm:text-base">
            Artigos, ciência dos ingredientes da Serra Gaúcha e receitas práticas sem glúten e sem lactose.
          </p>
        </div>

        <div className="mt-10 grid gap-8 lg:grid-cols-3">
          {posts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col justify-between overflow-hidden rounded-3xl border border-cultivida-forest/10 bg-white shadow-card"
            >
              <div>
                <img
                  src={post.coverImageUrl}
                  alt={post.title}
                  className="h-52 w-full object-cover"
                />
                <div className="p-6">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#1F5C38]">
                    <span className="uppercase tracking-wider">{post.category}</span>
                    <span className="inline-flex items-center gap-1 text-cultivida-forest/60">
                      <Clock className="h-3.5 w-3.5" />
                      {post.readingMinutes} min
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-xl font-extrabold leading-snug text-cultivida-forest">
                    {post.title}
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-cultivida-forest/75">
                    {post.excerpt}
                  </p>
                  <p className="mt-4 border-t border-cultivida-forest/10 pt-4 text-xs leading-relaxed text-cultivida-forest/80">
                    {post.content}
                  </p>
                </div>
              </div>

              <div className="border-t border-cultivida-forest/10 bg-[#F7F3EB]/50 px-6 py-3.5 text-[11px] font-semibold text-cultivida-forest/65">
                Por {post.authorName} • {new Date(post.publishedAt).toLocaleDateString("pt-BR")}
              </div>
            </article>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
