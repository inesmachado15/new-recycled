import { supabase } from "@/lib/supabaseClient";

// Filtros e leitura do catálogo, usados pela página /produtos no servidor
// (primeira lista e títulos, para o Google) e no browser (mudar de filtro).

export type Produto = {
  id: string;
  slug: string;
  sku: string | null;
  name: string;
  category: string;
  brand: string | null;
  reference: string | null;
  image_url: string | null;
  price: number | null;
  price_text: string | null;
  stock: number;
  min_stock: number;
  active: boolean;
  featured: boolean;
  allow_backorder: boolean;
  min_order_qty?: number | null;
};

export const PRODUTOS_POR_PAGINA = 40;

export const camposProdutos = `
  min_order_qty,
  id,
  slug,
  sku,
  name,
  category,
  brand,
  reference,
  image_url,
  price,
  price_text,
  stock,
  min_stock,
  active,
  featured,
  allow_backorder
`;

export const categorias = [
  "Todas",
  "Toners",
  "Tinteiros",
  "Consumíveis",
  "Papelaria",
  "Rolos Térmicos",
  "Impressoras",
];

export const disponibilidades = ["Todos", "Em stock", "Disponível por encomenda"];

export const marcas = [
  "Todas",
  "HP",
  "Canon",
  "Brother",
  "Epson",
  "Samsung",
  "Xerox",
  "Lexmark",
  "Konica Minolta",
  "Kyocera",
  "OKI",
  "Panasonic",
  "Apli",
  "Dohe",
  "Milan",
  "Oxford",
  "Carioca",
  "Bismark",
  "Ricoh",
  "Outras",
];

export const ordenacoes = [
  "Destaques primeiro",
  "Nome A-Z",
  "Preço crescente",
  "Preço decrescente",
];

export const tiposCartuchoToner = ["Todos", "Original", "Compatível"];
export const categoriasComTipo = ["Todas", "Toners", "Tinteiros", "Consumíveis"];

// marcas com filtro próprio — tudo o resto cai em "Outras"
export const marcasConhecidas = marcas.filter((m) => m !== "Todas" && m !== "Outras");

export type Filtros = {
  q: string;
  categoria: string;
  marca: string;
  disponibilidade: string;
  ordenacao: string;
  tipo: string;
};

export const filtrosPorOmissao: Filtros = {
  q: "",
  categoria: "Todas",
  marca: "Todas",
  disponibilidade: "Todos",
  ordenacao: "Destaques primeiro",
  tipo: "Todos",
};

export function valorValido(valor: string | null, lista: string[], omissao: string) {
  return valor && lista.includes(valor) ? valor : omissao;
}

// todos os filtros ficam no endereço (URL): sobrevivem ao "Voltar" e podem ser partilhados
export function construirUrl(filtros: Filtros, pagina: number) {
  const params = new URLSearchParams();
  if (filtros.q.trim()) params.set("q", filtros.q.trim());
  if (filtros.categoria !== "Todas") params.set("categoria", filtros.categoria);
  if (filtros.marca !== "Todas") params.set("marca", filtros.marca);
  if (filtros.disponibilidade !== "Todos") params.set("disponibilidade", filtros.disponibilidade);
  if (filtros.ordenacao !== "Destaques primeiro") params.set("ordem", filtros.ordenacao);
  if (filtros.tipo !== "Todos") params.set("tipo", filtros.tipo);
  if (pagina > 1) params.set("page", String(pagina));
  const qs = params.toString();
  return `/produtos${qs ? `?${qs}` : ""}`;
}

export type ResultadoProdutos = {
  chave: string;
  produtos: Produto[];
  total: number;
  erro: string;
};

const camposPesquisa = ["name", "category", "brand", "reference", "sku", "slug"];
const palavrasIgnoradas = ["a", "o", "e", "de", "da", "do", "das", "dos", "para", "com"];
const variantesComAcento: Record<string, string> = {
  a: "[aáàâãä]",
  e: "[eéèêë]",
  i: "[iíìîï]",
  o: "[oóòôõö]",
  u: "[uúùûü]",
  c: "[cç]",
  n: "[nñ]",
  "-": "[- ]?", // "TN-2420" encontra "TN2420"
};

/**
 * Transforma "toner lapis" numa expressão por palavra, que ignora acentos
 * ("lapis" encontra "Lápis"). Usada com imatch, que já ignora maiúsculas.
 */
export function padroesDaPesquisa(texto: string) {
  const palavras = texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/["\\^[\],]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const importantes = palavras.filter((p) => !palavrasIgnoradas.includes(p));

  return (importantes.length > 0 ? importantes : palavras).slice(0, 10).map((palavra) =>
    [...palavra]
      .map((letra) => variantesComAcento[letra] || (/[.*+?(){}|$]/.test(letra) ? `[${letra}]` : letra))
      .join("")
  );
}

export async function buscarProdutos(filtros: Filtros, pagina: number) {
  const inicio = (pagina - 1) * PRODUTOS_POR_PAGINA;
  const fim = inicio + PRODUTOS_POR_PAGINA - 1;

  let query = supabase
    .from("products")
    .select(camposProdutos, { count: "exact" })
    .eq("active", true);

  // cada palavra tem de aparecer em algum dos campos (vários .or() juntam-se com "e")
  for (const padrao of padroesDaPesquisa(filtros.q)) {
    query = query.or(camposPesquisa.map((campo) => `${campo}.imatch."${padrao}"`).join(","));
  }

  if (filtros.categoria !== "Todas") {
    query = query.eq("category", filtros.categoria);
  }

  if (filtros.marca !== "Todas" && filtros.marca !== "Outras") {
    // ilike: ignora maiúsculas/minúsculas ("XEROX" = "Xerox")
    query = query.ilike("brand", filtros.marca);
  }

  if (filtros.marca === "Outras") {
    const lista = marcasConhecidas.map((m) => `"${m}"`).join(",");
    query = query.or(`brand.is.null,brand.not.in.(${lista})`);
  }

  if (filtros.tipo === "Original") {
    query = query.ilike("name", "%Original%");
  }

  if (filtros.tipo === "Compatível") {
    query = query.or("name.ilike.%Compatível%,name.ilike.%Compativel%,name.ilike.%Genérico%,name.ilike.%Generico%");
  }

  if (filtros.disponibilidade === "Em stock") {
    query = query.gt("stock", 0);
  }

  if (filtros.disponibilidade === "Disponível por encomenda") {
    query = query.lte("stock", 0).eq("allow_backorder", true);
  }

  if (filtros.disponibilidade === "Todos") {
    query = query.or("stock.gt.0,allow_backorder.eq.true");
  }

  if (filtros.ordenacao === "Destaques primeiro") {
    query = query
      .order("featured", { ascending: false })
      .order("category", { ascending: true })
      .order("name", { ascending: true });
  } else if (filtros.ordenacao === "Nome A-Z") {
    query = query.order("name", { ascending: true });
  } else if (filtros.ordenacao === "Preço crescente") {
    query = query.order("price", { ascending: true, nullsFirst: false });
  } else if (filtros.ordenacao === "Preço decrescente") {
    query = query.order("price", { ascending: false, nullsFirst: false });
  }

  const { data, error, count } = await query.range(inicio, fim);

  // página para lá do fim da lista (link antigo ou escrito à mão): lista vazia, não é um erro
  if (error?.code === "PGRST103") {
    return { produtos: [] as Produto[], total: 0, erro: "" };
  }

  if (error) {
    return { produtos: [] as Produto[], total: 0, erro: `Erro ao carregar produtos: ${error.message}` };
  }

  return { produtos: (data || []) as Produto[], total: count || 0, erro: "" };
}

export function lerEstadoDoUrl(searchParams: Pick<URLSearchParams, "get">) {
  return {
    pagina: Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1),
    filtros: {
      q: (searchParams.get("q") || "").trim(),
      categoria: valorValido(searchParams.get("categoria"), categorias, "Todas"),
      marca: searchParams.get("marca") || "Todas",
      disponibilidade: valorValido(searchParams.get("disponibilidade"), disponibilidades, "Todos"),
      ordenacao: valorValido(searchParams.get("ordem"), ordenacoes, "Destaques primeiro"),
      tipo: valorValido(searchParams.get("tipo"), tiposCartuchoToner, "Todos"),
    } as Filtros,
  };
}


/** Título da lista conforme a categoria e a marca: "Toners HP", "Tinteiros", "Produtos Milan". */
export function tituloDaLista(filtros: Filtros) {
  const temMarca = filtros.marca !== "Todas" && filtros.marca !== "Outras";
  if (filtros.categoria !== "Todas") {
    return temMarca ? `${filtros.categoria} ${filtros.marca}` : filtros.categoria;
  }
  return temMarca ? `Produtos ${filtros.marca}` : "Catálogo";
}

/** Título do separador do browser: "Toners HP, página 2". */
export function tituloDoSeparador(filtros: Filtros, pagina: number) {
  const nome = tituloDaLista(filtros);
  const base = nome === "Catálogo" ? "Catálogo de toners, tinteiros e papelaria" : nome;
  return pagina > 1 ? `${base}, página ${pagina}` : base;
}
