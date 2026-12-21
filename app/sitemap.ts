import { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { categorias, construirUrl, filtrosPorOmissao, marcas } from "@/lib/catalogo";

// Refeito de hora a hora; sem isto só mudava quando se publicava o site
export const revalidate = 3600;

// listas com menos produtos do que isto não valem uma entrada própria no Google
const MINIMO_POR_LISTA = 5;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = "https://www.new-recycled.pt";

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/produtos`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    // /como-encomendar e /contacto redirecionam para /sobre, por isso não entram aqui
    { url: `${baseUrl}/sobre`, lastModified: new Date(), changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/devolucoes`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/termos`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/privacidade`, lastModified: new Date(), changeFrequency: "yearly", priority: 0.3 },
  ];

  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    // Buscar todos os produtos em páginas de 1000
    let todos: { slug: string; updated_at: string; category: string; brand: string | null }[] = [];
    let from = 0;
    while (true) {
      const { data: lote } = await supabase
        .from("products")
        .select("slug, updated_at, category, brand")
        .eq("active", true)
        .order("slug")
        .range(from, from + 999);
      if (!lote || lote.length === 0) break;
      todos = todos.concat(lote);
      if (lote.length < 1000) break;
      from += 1000;
    }
    const data = todos;

    const productRoutes: MetadataRoute.Sitemap = (data || []).map((p) => ({
      url: `${baseUrl}/produtos/${p.slug}`,
      lastModified: p.updated_at ? new Date(p.updated_at) : new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));

    // páginas de categoria, de marca e de categoria + marca (ex.: Toners HP)
    const contagem = new Map<string, number>();
    const contar = (categoria: string, marca: string) => {
      // o & tem de ir escapado: o Next escreve o endereço tal e qual no XML
      const caminho = construirUrl({ ...filtrosPorOmissao, categoria, marca }, 1).replace(/&/g, "&amp;");
      contagem.set(caminho, (contagem.get(caminho) || 0) + 1);
    };
    for (const p of data) {
      const categoria = categorias.includes(p.category) ? p.category : null;
      const marca = marcas.find((m) => m.toLowerCase() === p.brand?.toLowerCase());
      if (categoria) contar(categoria, "Todas");
      if (marca) contar("Todas", marca);
      if (categoria && marca) contar(categoria, marca);
    }
    const listRoutes: MetadataRoute.Sitemap = [...contagem]
      .filter(([, n]) => n >= MINIMO_POR_LISTA)
      .map(([caminho]) => ({
        url: `${baseUrl}${caminho}`,
        changeFrequency: "weekly" as const,
        priority: 0.8,
      }));

    return [...staticRoutes, ...listRoutes, ...productRoutes];
  } catch {
    return staticRoutes;
  }
}
