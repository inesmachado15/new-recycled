import sharp from "sharp";
import { supabase } from "@/lib/supabaseClient";

// Versão da imagem só para o Google Merchant Center: põe fundo branco à volta
// das imagens estreitas ou pequenas até ficarem quadradas e com pelo menos 500 × 500.
// As imagens do site não mudam.
export const runtime = "nodejs";
export const revalidate = 604800; // uma semana

const LADO_MINIMO = 500;
const ORIGEM_PERMITIDA = "https://cdn.muchocartucho.net/";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const { data: produto } = await supabase
    .from("products")
    .select("image_url")
    .eq("slug", slug)
    .eq("active", true)
    .maybeSingle();

  const url = produto?.image_url;
  if (!url || !url.startsWith(ORIGEM_PERMITIDA)) {
    return new Response("Imagem não encontrada", { status: 404 });
  }

  const resp = await fetch(url, { next: { revalidate } });
  if (!resp.ok) return new Response("Imagem não encontrada", { status: 404 });
  const original = Buffer.from(await resp.arrayBuffer());

  const imagem = sharp(original).flatten({ background: "#ffffff" });
  const { width = 0, height = 0 } = await sharp(original).metadata();
  if (!width || !height) return new Response("Imagem inválida", { status: 404 });

  const lado = Math.max(LADO_MINIMO, width, height);
  const cima = Math.floor((lado - height) / 2);
  const esquerda = Math.floor((lado - width) / 2);

  const final = await imagem
    .extend({
      top: cima,
      bottom: lado - height - cima,
      left: esquerda,
      right: lado - width - esquerda,
      background: "#ffffff",
    })
    .jpeg({ quality: 90 })
    .toBuffer();

  return new Response(new Uint8Array(final), {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
