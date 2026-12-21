import type { Metadata } from "next";
import ListaProdutos from "./ListaProdutos";
import { buscarProdutos, construirUrl, filtrosPorOmissao, lerEstadoDoUrl, tituloDaLista } from "@/lib/catalogo";
import { cache } from "react";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function lerEstado(searchParams: Props["searchParams"]) {
  const recebidos = await searchParams;
  const params = new URLSearchParams();
  for (const [nome, valor] of Object.entries(recebidos)) {
    const primeiro = Array.isArray(valor) ? valor[0] : valor;
    if (primeiro) params.set(nome, primeiro);
  }
  return lerEstadoDoUrl(params);
}

// a mesma lista serve o título e a página: um só pedido ao Supabase
const lerLista = cache(async (chave: string) => {
  const { filtros, pagina } = lerEstadoDoUrl(new URL(chave, "https://www.new-recycled.pt").searchParams);
  return { chave, ...(await buscarProdutos(filtros, pagina)) };
});

const descricoes: Record<string, string> = {
  Toners: "toners originais e compatíveis",
  Tinteiros: "tinteiros originais e compatíveis",
  "Consumíveis": "tambores, fusores e outros consumíveis para impressoras",
  Papelaria: "material de papelaria, escritório e escola",
  "Rolos Térmicos": "rolos de papel térmico para caixas registadoras e terminais",
  Impressoras: "impressoras e multifunções",
};

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { filtros, pagina } = await lerEstado(searchParams);
  const lista = await lerLista(construirUrl(filtros, pagina));

  const nome = tituloDaLista(filtros);
  const base = nome === "Catálogo" ? "Catálogo de toners, tinteiros e papelaria" : nome;
  const title = pagina > 1 ? `${base}, página ${pagina}` : base;

  const marca = filtros.marca !== "Todas" && filtros.marca !== "Outras" ? ` ${filtros.marca}` : "";
  const oque = descricoes[filtros.categoria] || (marca ? "produtos" : "toners, tinteiros, consumíveis e papelaria");
  const description = `Compre ${oque}${marca} na New & Recycled. Portes fixos de 3,75€, grátis a partir de 60€. Pagamento por Multibanco ou MB WAY.`;

  // Pesquisas, ordenações e outros filtros são variações da mesma lista:
  // para o Google só contam a categoria, a marca e a página.
  const canonical = construirUrl(
    { ...filtrosPorOmissao, categoria: filtros.categoria, marca: filtros.marca },
    pagina
  );
  const semInteresse = Boolean(filtros.q) || (!lista.erro && lista.total === 0);

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, images: ["/logotipo.png"] },
    ...(semInteresse ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ProdutosPage({ searchParams }: Props) {
  const { filtros, pagina } = await lerEstado(searchParams);
  const inicial = await lerLista(construirUrl(filtros, pagina));
  return <ListaProdutos inicial={inicial} />;
}
