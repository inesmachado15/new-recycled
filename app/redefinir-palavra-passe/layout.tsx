import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Definir nova palavra-passe",
  description:
    "Defina uma nova palavra-passe para a sua conta New & Recycled.",
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
