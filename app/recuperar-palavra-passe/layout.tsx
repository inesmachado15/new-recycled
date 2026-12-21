import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Recuperar palavra-passe",
  description:
    "Receba por email uma ligação para definir uma nova palavra-passe da sua conta New & Recycled.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
