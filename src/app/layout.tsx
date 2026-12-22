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
  title: "CultiVida (@cultividabr) | Cremes Artesanais em Moinho de Pedra — Vegano & Zero Açúcar",
  description:
    "Cultivando o que há de melhor em você. Cremes artesanais de Coco & Caju, Caju & Uva, Caju & Cacau e Amendoim moídos em pedra — sem lactose, sem açúcar, sem glúten e 100% vegano.",
  metadataBase: new URL("https://cultividabr.com.br"),
  openGraph: {
    title: "CultiVida | Cultivando o que há de melhor em você",
    description:
      "Cremes de castanhas artesanais em moinho de pedra (190g e 45g) com compra segura via Mercado Pago.",
    siteName: "CultiVida",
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
