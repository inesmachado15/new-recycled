import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";

export const metadata: Metadata = {
  title: {
    default: "New & Recycled | Toners, tinteiros e material de escritório",
    template: "%s | New & Recycled",
  },
  description:
    "Loja online de toners, tinteiros, consumíveis e papelaria para empresas e particulares. Pagamento seguro por Multibanco e MB WAY.",
  keywords: [
    "toners", "tinteiros", "consumíveis impressoras", "material de escritório",
    "papelaria", "cartuchos HP", "cartuchos Canon", "toner compatível",
    "toner Brother", "toner Lexmark", "toner Konica Minolta",
    "material escolar", "New & Recycled",
    "tinteiros São Domingos de Rana", "toners Cascais", "tinteiros Cascais",
    "material escritório Cascais", "loja tinteiros Lisboa", "toner online Portugal",
  ],
  authors: [{ name: "New & Recycled" }],
  creator: "New & Recycled",
  publisher: "New & Recycled",
  metadataBase: new URL("https://www.new-recycled.pt"),
  verification: {
    google: "rjNhsxl0ILzQcrp-xlY-nE3HAw2JpXs75oJPiQ23EUc",
  },
  openGraph: {
    type: "website",
    locale: "pt_PT",
    siteName: "New & Recycled",
    title: "New & Recycled | Toners, tinteiros e material de escritório",
    description:
      "Toners, tinteiros, consumíveis e papelaria para empresas e particulares. Pagamento seguro por Multibanco e MB WAY.",
    url: "https://www.new-recycled.pt",
    images: [
      {
        url: "/logotipo.png",
        width: 800,
        height: 600,
        alt: "New & Recycled",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "New & Recycled | Toners, tinteiros e material de escritório",
    description:
      "Toners, tinteiros e material de escritório. Pagamento seguro por Multibanco e MB WAY.",
    images: ["/logotipo.png"],
  },
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
    apple: "/logotipo.png",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const localBusinessSchema = {
  "@context": "https://schema.org",
  "@type": "Store",
  name: "New & Recycled",
  description: "Loja online de toners, tinteiros e material de escritório. Mais de 9.000 produtos para impressoras, escritórios e escolas.",
  url: "https://www.new-recycled.pt",
  telephone: "+351968120503",
  address: {
    "@type": "PostalAddress",
    streetAddress: "São Domingos de Rana",
    addressLocality: "Cascais",
    addressRegion: "Lisboa",
    postalCode: "2785",
    addressCountry: "PT",
  },
  geo: {
    "@type": "GeoCoordinates",
    latitude: 38.7,
    longitude: -9.33,
  },
  areaServed: [
    { "@type": "Country", name: "Portugal" },
    { "@type": "Country", name: "Espanha" },
  ],
  priceRange: "€€",
  currenciesAccepted: "EUR",
  paymentAccepted: "Multibanco, MB WAY",
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Toners, tinteiros e material de escritório",
    numberOfItems: 9000,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-PT" className={figtree.variable}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessSchema) }}
        />
      </head>
      <body className="bg-[#e8ead8]">
        <Header />
        {children}
        <Footer />
        <WhatsAppButton />
      </body>
    </html>
  );
}
