import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Criar conta",
  description:
    "Crie uma conta na New & Recycled para encomendar e acompanhar as suas encomendas.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
