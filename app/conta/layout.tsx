import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "A minha conta",
  description:
    "Consulte os seus dados e as suas encomendas na New & Recycled.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
