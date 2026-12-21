import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Finalizar encomenda",
  description:
    "Indique os dados de envio e de faturação para concluir a sua encomenda na New & Recycled.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
