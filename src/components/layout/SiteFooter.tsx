import React from "react";
import Link from "next/link";
import { Leaf, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";
import { CULTIVIDA_BRAND } from "@/lib/catalog/seed-data";
import { ALL_DISPLAY_CARD_BRANDS } from "@/lib/validators/luhn";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#12261A] text-[#F7F3EB]">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Coluna 1: Identidade Real Garibaldi/RS */}
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1F6E3A] text-white">
                <Leaf className="h-5 w-5" />
              </span>
              <div>
                <span className="font-display text-xl font-extrabold tracking-tight text-white">
                  {CULTIVIDA_BRAND.legalName}
                </span>
                <p className="text-[11px] font-semibold text-emerald-300">
                  {CULTIVIDA_BRAND.instagram}
                </p>
              </div>
            </div>

            <p className="mt-3 text-xs font-bold italic text-emerald-200">
              &ldquo;{CULTIVIDA_BRAND.slogan}&rdquo;
            </p>

            <ul className="mt-4 space-y-2 text-xs text-[#F7F3EB]/80">
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>{CULTIVIDA_BRAND.fullAddress}</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <a
                  href={CULTIVIDA_BRAND.whatsappLink}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-white"
                >
                  WhatsApp: {CULTIVIDA_BRAND.whatsappDisplay}
                </a>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <a href={`mailto:${CULTIVIDA_BRAND.email}`} className="hover:text-white">
                  {CULTIVIDA_BRAND.email}
                </a>
              </li>
            </ul>
            <p className="mt-3 font-mono text-[11px] text-[#F7F3EB]/60">
              CNPJ: {CULTIVIDA_BRAND.cnpj}
            </p>
          </div>

          {/* Coluna 2: Navegação */}
          <div>
            <h3 className="font-display text-xs font-extrabold uppercase tracking-widest text-emerald-300">
              Institucional & Loja
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs text-[#F7F3EB]/85">
              <li>
                <Link href="/produtos" className="hover:text-white">
                  Nossos Produtos
                </Link>
              </li>
              <li>
                <Link href="/quem-somos" className="hover:text-white">
                  Quem Somos (Garibaldi/RS)
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-white">
                  Blog Cultivida
                </Link>
              </li>
              <li>
                <Link href="/lojista" className="font-bold text-amber-300 hover:text-white">
                  Oi, Lojista! (Portal B2B)
                </Link>
              </li>
              <li>
                <Link href="/contato" className="hover:text-white">
                  Fale Conosco
                </Link>
              </li>
            </ul>
          </div>

          {/* Coluna 3: Minha Conta & Políticas */}
          <div>
            <h3 className="font-display text-xs font-extrabold uppercase tracking-widest text-emerald-300">
              Conta & Frete Grátis
            </h3>
            <ul className="mt-4 space-y-2 text-xs text-[#F7F3EB]/85">
              <li>
                <Link href="/cadastro" className="hover:text-white">
                  Abrir Minha Conta
                </Link>
              </li>
              <li>
                <Link href="/conta" className="hover:text-white">
                  Meus Pedidos, Rastreio & Notificações
                </Link>
              </li>
              <li>
                <Link href="/conta/cartoes" className="hover:text-white">
                  Carteira de Cartões Tokenizados
                </Link>
              </li>
            </ul>

            <div className="mt-4 rounded-2xl border border-white/10 bg-white/5 p-3 text-[11px] leading-relaxed text-[#F7F3EB]/80">
              <strong className="text-emerald-300">Regras de Frete Grátis:</strong>
              <br />• Sul (RS, SC, PR): acima de <strong>R$ 149</strong>
              <br />• Sudeste & CO: acima de <strong>R$ 199</strong>
              <br />• Norte & Nordeste: acima de <strong>R$ 249</strong>
            </div>
          </div>

          {/* Coluna 4: Meios de Pagamento & 8 Bandeiras */}
          <div>
            <h3 className="font-display text-xs font-extrabold uppercase tracking-widest text-emerald-300">
              Formas de Pagamento Seguras
            </h3>
            <div className="mt-4 flex flex-wrap gap-1.5">
              <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200">
                PIX (-3% OFF)
              </span>
              <span className="rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white">
                Boleto
              </span>
              {ALL_DISPLAY_CARD_BRANDS.map((b) => (
                <span
                  key={b.id}
                  className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase text-[#F7F3EB]/90"
                >
                  {b.label}
                </span>
              ))}
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-[11px] text-[#F7F3EB]/85">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                Parcelamento em <strong>até 3x sem juros</strong>. Ambiente blindado PCI-DSS (Zero PAN/CVV no servidor) e LGPD.
              </span>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-[#F7F3EB]/60 sm:flex-row">
          <p>
            © {new Date().getFullYear()} {CULTIVIDA_BRAND.legalName} — CNPJ {CULTIVIDA_BRAND.cnpj} — Garibaldi/RS.
          </p>
          <p>{CULTIVIDA_BRAND.domain}</p>
        </div>
      </div>
    </footer>
  );
}
