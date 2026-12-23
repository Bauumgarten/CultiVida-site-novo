import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans, Syne } from "next/font/google";
import { AppProviders } from "@/providers/AppProviders";
import { CartDrawer } from "@/components/layout/CartDrawer";
import "./globals.css";

const syne = Syne({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-syne",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title:
    "Cultivida Produtos Naturais (@cultividabr) | Cremes de Castanhas Sem Glúten e Sem Lactose — Garibaldi/RS",
  description:
    "Cultivar o natural é o nosso propósito. Cremes de Castanha de Caju, Coco, Cacau, Casca da Uva e Amendoim sem glúten, sem lactose e livres de conservantes — Garibaldi/RS.",
  metadataBase: new URL("https://cultividabr.com.br"),
  openGraph: {
    title: "Cultivida Produtos Naturais | Cultivar o natural é o nosso propósito",
    description:
      "Cremes de castanhas artesanais produzidos em Garibaldi/RS com frete grátis regional, 3% OFF no Pix e até 3x sem juros.",
    siteName: "Cultivida Produtos Naturais",
    locale: "pt_BR",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${syne.variable} ${jakarta.variable} ${inter.variable}`}
    >
      <body className="min-h-screen bg-cultivida-linen font-sans text-cultivida-forest antialiased">
        <AppProviders>
          {children}
          <CartDrawer />
        </AppProviders>
      </body>
    </html>
  );
}
