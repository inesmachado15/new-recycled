import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { exigirAdmin } from "@/lib/autorizacaoApi";

// Aceita o segredo (Google Sheets, scripts) OU o login de administrador (painel admin).
export async function POST(req: NextRequest) {
  const segredo = process.env.REVALIDATE_SECRET;
  const comSegredo = !!segredo && req.headers.get("x-revalidate-secret") === segredo;
  if (!comSegredo) {
    const autorizacao = await exigirAdmin(req);
    if (!autorizacao.ok) return autorizacao.resposta;
  }

  const { slug } = await req.json();

  revalidatePath("/produtos/[slug]", "page");
  revalidatePath("/produtos", "page");
  revalidatePath("/", "page");

  if (slug) {
    revalidatePath(`/produtos/${slug}`, "page");
  }

  return NextResponse.json({ revalidated: true, slug });
}
