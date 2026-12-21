import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Carrinho",
  description:
    "Reveja os produtos, as quantidades e o total da sua encomenda na New & Recycled.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
