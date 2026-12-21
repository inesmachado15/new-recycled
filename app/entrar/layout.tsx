import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Entrar",
  description:
    "Inicie sessão na sua conta New & Recycled para encomendar e acompanhar as suas encomendas.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
