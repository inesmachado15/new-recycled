"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Produto = {
  id: string;
  slug: string;
  sku: string | null;
  name: string;
  category: string;
  brand: string | null;
  reference: string | null;
  description: string | null;
  compatibility: string | null;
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

type CarrinhoItem = {
  id: string;
  quantidade: number;
};

const PRODUTOS_POR_PAGINA = 40;

const camposProdutos = `
  min_order_qty,
  id,
  slug,
  sku,
  name,
  category,
  brand,
  reference,
  description,
  compatibility,
  image_url,
  price,
  price_text,
  stock,
  min_stock,
  active,
  featured,
  allow_backorder
`;

const categorias = [
  "Todas",
  "Toners",
  "Tinteiros",
  "Consumíveis",
  "Papelaria",
  "Rolos Térmicos",
  "Impressoras",
];

const disponibilidades = ["Todos", "Em stock", "Disponível por encomenda"];

const marcas = [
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

const ordenacoes = [
  "Destaques primeiro",
  "Nome A-Z",
  "Preço crescente",
  "Preço decrescente",
];

function formatarPreco(produto: Produto) {
  if (produto.price_text) return produto.price_text;
  if (produto.price === null) return "Sob consulta";
  return `${Number(produto.price).toFixed(2).replace(".", ",")}€`;
}

function produtoDisponivel(produto: Produto) {
  return produto.stock > 0 || produto.allow_backorder;
}

const tiposCartuchoToner = ["Todos", "Original", "Compatível"];
const categoriasComTipo = ["Todas", "Toners", "Tinteiros", "Consumíveis"];

// marcas com filtro próprio — tudo o resto cai em "Outras"
const marcasConhecidas = marcas.filter((m) => m !== "Todas" && m !== "Outras");

type Filtros = {
  q: string;
  categoria: string;
  marca: string;
  disponibilidade: string;
  ordenacao: string;
  tipo: string;
};

const filtrosPorOmissao: Filtros = {
  q: "",
  categoria: "Todas",
  marca: "Todas",
  disponibilidade: "Todos",
  ordenacao: "Destaques primeiro",
  tipo: "Todos",
};

function valorValido(valor: string | null, lista: string[], omissao: string) {
  return valor && lista.includes(valor) ? valor : omissao;
}

// todos os filtros ficam no endereço (URL): sobrevivem ao "Voltar" e podem ser partilhados
function construirUrl(filtros: Filtros, pagina: number) {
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

type ResultadoProdutos = {
  chave: string;
  produtos: Produto[];
  total: number;
  erro: string;
};

async function buscarProdutos(filtros: Filtros, pagina: number) {
  const inicio = (pagina - 1) * PRODUTOS_POR_PAGINA;
  const fim = inicio + PRODUTOS_POR_PAGINA - 1;

  let query = supabase
    .from("products")
    .select(camposProdutos, { count: "exact" })
    .eq("active", true);

  const termo = filtros.q.trim().replace(/,/g, " ");

  if (termo) {
    query = query.or(
      `name.ilike.%${termo}%,category.ilike.%${termo}%,brand.ilike.%${termo}%,reference.ilike.%${termo}%,sku.ilike.%${termo}%,slug.ilike.%${termo}%`
    );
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

  if (error) {
    return { produtos: [] as Produto[], total: 0, erro: `Erro ao carregar produtos: ${error.message}` };
  }

  return { produtos: (data || []) as Produto[], total: count || 0, erro: "" };
}

export default function ProdutosPage() {
  return (
    <Suspense>
      <ProdutosConteudo />
    </Suspense>
  );
}

function lerEstadoDoUrl(searchParams: URLSearchParams | ReturnType<typeof useSearchParams>) {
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

function ProdutosConteudo() {
  const searchParams = useSearchParams();

  // Os filtros vivem no estado da página (resposta imediata) e são copiados para o
  // endereço com history.replaceState, sem passar pela navegação do Next — assim
  // sobrevivem ao "Voltar" e podem ser partilhados, sem depender do router.
  const textoUrl = searchParams.toString();
  const [estado, setEstado] = useState(() => lerEstadoDoUrl(searchParams));
  const [textoUrlAnterior, setTextoUrlAnterior] = useState(textoUrl);
  if (textoUrl !== textoUrlAnterior) {
    // o URL mudou por fora (paginação, Voltar, link do cabeçalho): segue o URL
    setTextoUrlAnterior(textoUrl);
    setEstado(lerEstadoDoUrl(searchParams));
  }

  const { pagina, filtros } = estado;
  const {
    q: pesquisa,
    categoria,
    marca,
    disponibilidade,
    ordenacao,
    tipo: tipoCartuchoToner,
  } = filtros;

  // marca vinda de um link (ex.: página do produto) que não está na lista
  const opcoesMarca = marcas.some((m) => m.toLowerCase() === marca.toLowerCase())
    ? marcas
    : [...marcas.slice(0, -1), marca, "Outras"];

  const chave = construirUrl(filtros, pagina);

  const [resultado, setResultado] = useState<ResultadoProdutos>({
    chave: "",
    produtos: [],
    total: 0,
    erro: "",
  });
  const [mensagem, setMensagem] = useState("");

  const [pesquisaInput, setPesquisaInput] = useState(pesquisa);
  const [pesquisaAnterior, setPesquisaAnterior] = useState(pesquisa);
  if (pesquisa !== pesquisaAnterior) {
    // a pesquisa mudou (Voltar, link do cabeçalho, limpar): acompanha a caixa
    setPesquisaAnterior(pesquisa);
    if (pesquisaInput.trim() !== pesquisa) setPesquisaInput(pesquisa);
  }

  const aCarregar = resultado.chave !== chave;
  const produtos = resultado.produtos;
  const totalProdutos = resultado.total;
  const erro = resultado.erro;
  const totalPaginas = Math.ceil(totalProdutos / PRODUTOS_POR_PAGINA);

  function urlParaPagina(novaPagina: number) {
    return construirUrl(filtros, novaPagina);
  }

  // mudar um filtro volta sempre à página 1 e cria uma entrada no histórico
  // (pushState nativo, sem router), para o "Voltar" regressar à lista anterior;
  // a pesquisa escrita usa replaceState para não encher o histórico a cada tecla
  function mudarFiltros(alteracoes: Partial<Filtros>, substituir = false) {
    const novosFiltros = { ...filtros, ...alteracoes };
    setEstado({ pagina: 1, filtros: novosFiltros });
    const url = construirUrl(novosFiltros, 1);
    const urlAtual = window.location.pathname + window.location.search;
    if (substituir || url === urlAtual) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
    // escolher um filtro sobe ao topo da lista (a pesquisa escrita não salta)
    if (!substituir) window.scrollTo({ top: 0, behavior: "instant" });
  }

  useEffect(() => {
    if (pesquisaInput.trim() === pesquisa) return;
    const temporizador = setTimeout(() => {
      mudarFiltros({ q: pesquisaInput.trim() }, true);
    }, 500);
    return () => clearTimeout(temporizador);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pesquisaInput]);

  // carrega os produtos sempre que os filtros ou a página mudam; respostas atrasadas de pedidos antigos são ignoradas
  useEffect(() => {
    let ativo = true;
    const filtrosPedido: Filtros = {
      q: pesquisa,
      categoria,
      marca,
      disponibilidade,
      ordenacao,
      tipo: tipoCartuchoToner,
    };

    buscarProdutos(filtrosPedido, pagina).then((r) => {
      if (!ativo) return;
      setResultado({ chave, ...r });

      const scrollGuardado = sessionStorage.getItem("produtos_scroll");
      if (scrollGuardado) {
        sessionStorage.removeItem("produtos_scroll");
        requestAnimationFrame(() => window.scrollTo({ top: parseInt(scrollGuardado, 10) }));
      }
    });

    return () => {
      ativo = false;
    };
  }, [chave, pagina, pesquisa, categoria, marca, disponibilidade, ordenacao, tipoCartuchoToner]);

  function adicionarAoCarrinho(produto: Produto) {
    setMensagem("");

    if (!produtoDisponivel(produto)) {
      setMensagem("Este produto não está disponível para encomenda.");
      return;
    }

    if (produto.price === null) {
      setMensagem("Este produto ainda não tem preço definido.");
      return;
    }

    const carrinhoAtual: CarrinhoItem[] = JSON.parse(
      localStorage.getItem("carrinho") || "[]"
    );

    const itemExistente = carrinhoAtual.find((item) => item.id === produto.id);

    let novoCarrinho: CarrinhoItem[];

    if (itemExistente) {
      novoCarrinho = carrinhoAtual.map((item) =>
        item.id === produto.id
          ? { ...item, quantidade: item.quantidade + 1 }
          : item
      );
    } else {
      novoCarrinho = [
        ...carrinhoAtual,
        { id: produto.id, quantidade: Math.max(1, produto.min_order_qty || 1) },
      ];
    }

    localStorage.setItem("carrinho", JSON.stringify(novoCarrinho));
    window.dispatchEvent(new Event("storage"));

    setMensagem(`"${produto.name}" foi adicionado ao carrinho.`);
  }

  function limparFiltros() {
    setPesquisaInput("");
    mudarFiltros(filtrosPorOmissao);
  }

  function renderPaginacao() {
    if (totalPaginas <= 1) return null;

    const paginas: (number | "...")[] = [];
    if (totalPaginas <= 7) {
      for (let i = 1; i <= totalPaginas; i++) paginas.push(i);
    } else {
      paginas.push(1);
      if (pagina > 3) paginas.push("...");
      for (let i = Math.max(2, pagina - 1); i <= Math.min(totalPaginas - 1, pagina + 1); i++) {
        paginas.push(i);
      }
      if (pagina < totalPaginas - 2) paginas.push("...");
      paginas.push(totalPaginas);
    }

    return (
      <div className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
        {pagina > 1 ? (
          <Link
            href={urlParaPagina(pagina - 1)}
            onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 transition hover:border-green-700 hover:text-green-700"
          >
            ← Anterior
          </Link>
        ) : (
          <span className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-300 cursor-not-allowed">
            ← Anterior
          </span>
        )}

        {paginas.map((p, i) =>
          p === "..." ? (
            <span key={`ellipsis-${i}`} className="px-2 text-slate-400">…</span>
          ) : (
            <Link
              key={p}
              href={urlParaPagina(p)}
              onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}
              className={`min-w-[2.5rem] rounded-lg border px-3 py-2 text-center text-sm font-bold transition ${
                p === pagina
                  ? "border-green-700 bg-green-700 text-white"
                  : "border-slate-300 text-slate-600 hover:border-green-700 hover:text-green-700"
              }`}
            >
              {p}
            </Link>
          )
        )}

        {pagina < totalPaginas ? (
          <Link
            href={urlParaPagina(pagina + 1)}
            onClick={() => window.scrollTo({ top: 0, behavior: "instant" })}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-600 transition hover:border-green-700 hover:text-green-700"
          >
            Próxima →
          </Link>
        ) : (
          <span className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-bold text-slate-300 cursor-not-allowed">
            Próxima →
          </span>
        )}
      </div>
    );
  }

  return (
    <main className="min-h-screen px-3 py-8 text-slate-900 sm:px-6">
      <section className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.3em] text-green-700">
              Produtos
            </p>

            <h1 className="mt-2 text-4xl font-black tracking-tight">
              Catálogo
            </h1>

            <p className="mt-3 max-w-4xl text-base leading-7 text-slate-600">
              Encontre toners, tinteiros, consumíveis e papelaria

            </p>
          </div>

          <Link
            href="/carrinho"
            className="rounded-lg bg-green-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-green-800"
          >
            Ver carrinho
          </Link>
        </div>

        {erro && (
          <p className="mt-6 rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700">
            {erro}
          </p>
        )}

        {mensagem && (
          <p className="mt-6 rounded-2xl bg-green-50 p-4 text-sm font-bold text-green-800">
            {mensagem}
          </p>
        )}

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
          {/* Linha 1: filtros */}
          <div className="flex flex-wrap gap-3">
            <div className="flex min-w-[200px] flex-1 flex-col gap-1">
              <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Pesquisa</span>
              <input
                value={pesquisaInput}
                onChange={(event) => setPesquisaInput(event.target.value)}
                placeholder="Nome, marca ou referência..."
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm outline-none transition focus:border-green-700"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Categoria</span>
              <select
                value={categoria}
                onChange={(event) => {
                  const nova = event.target.value;
                  mudarFiltros(
                    categoriasComTipo.includes(nova)
                      ? { categoria: nova }
                      : { categoria: nova, tipo: "Todos" }
                  );
                }}
                className="rounded-2xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-green-700"
              >
                {categorias.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Marca</span>
              <select
                value={marca}
                onChange={(event) => mudarFiltros({ marca: event.target.value })}
                className="rounded-2xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-green-700"
              >
                {opcoesMarca.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Disponibilidade</span>
              <select
                value={disponibilidade}
                onChange={(event) => mudarFiltros({ disponibilidade: event.target.value })}
                className="rounded-2xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-green-700"
              >
                {disponibilidades.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <span className="px-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">Ordenar</span>
              <select
                value={ordenacao}
                onChange={(event) => mudarFiltros({ ordenacao: event.target.value })}
                className="rounded-2xl border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-green-700"
              >
                {ordenacoes.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Linha 2: tipo + limpar + contagem */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {categoriasComTipo.includes(categoria) && (
              <>
                <span className="text-xs font-semibold text-slate-500">Tipo:</span>
                {tiposCartuchoToner.map((tipo) => (
                  <button
                    key={tipo}
                    type="button"
                    onClick={() => mudarFiltros({ tipo })}
                    className={`rounded-lg border px-4 py-1.5 text-xs font-bold transition ${
                      tipoCartuchoToner === tipo
                        ? "border-green-700 bg-green-700 text-white"
                        : "border-slate-300 bg-white text-slate-600 hover:border-green-700 hover:text-green-700"
                    }`}
                  >
                    {tipo}
                  </button>
                ))}
                <span className="text-slate-200">|</span>
              </>
            )}
            <button
              type="button"
              onClick={limparFiltros}
              className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-bold text-slate-600 transition hover:border-green-700 hover:text-green-700"
            >
              Limpar filtros
            </button>
            <span className="ml-auto text-sm text-slate-500">
              {aCarregar ? (
                "A carregar…"
              ) : (
                <>
                  {totalPaginas > 1 && (
                    <span className="mr-2">Página {pagina} de {totalPaginas} ·</span>
                  )}
                  <span className="font-bold text-slate-900">{totalProdutos}</span> produto{totalProdutos === 1 ? "" : "s"}
                </>
              )}
            </span>
          </div>
        </section>

        {aCarregar ? (
          <section className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 20 }).map((_, i) => (
              <div
                key={i}
                className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
              >
                <div className="h-32 animate-pulse bg-slate-100 sm:h-40" />
                <div className="flex flex-col gap-3 p-4">
                  <div className="h-4 w-20 animate-pulse rounded-full bg-slate-100" />
                  <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                  <div className="mt-2 h-8 w-full animate-pulse rounded-full bg-slate-100" />
                </div>
              </div>
            ))}
          </section>
        ) : produtos.length === 0 ? (
          <section className="mt-6 rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center shadow-sm">
            <h2 className="text-2xl font-black">Nenhum produto encontrado.</h2>

            <p className="mt-3 text-sm text-slate-500">
              Tente limpar os filtros ou pesquisar por outro termo.
            </p>

            <button
              type="button"
              onClick={limparFiltros}
              className="mt-5 rounded-lg bg-green-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-green-800"
            >
              Limpar filtros
            </button>
          </section>
        ) : (
          <>
            <section className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-5">
              {produtos.map((produto) => {
                const disponivel = produtoDisponivel(produto);
                const emStock = produto.stock > 0;
                const semPreco = produto.price === null;

                return (
                  <article
                    key={produto.id}
                    className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                  >
                    <Link
                      href={`/produtos/${produto.slug}`}
                      onClick={() => sessionStorage.setItem("produtos_scroll", String(window.scrollY))}
                      className="flex h-32 items-center justify-center bg-slate-50 p-3 sm:h-40 sm:p-5"
                    >
                      {produto.image_url ? (
                        <img
                          src={produto.image_url}
                          alt={produto.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-2xl border border-dashed border-slate-300 text-center text-xs font-bold text-slate-400">
                          Sem imagem
                        </div>
                      )}
                    </Link>

                    <div className="flex flex-1 flex-col p-3 sm:p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-lg bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
                          {produto.category}
                        </span>
                        {produto.brand && (
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                            {produto.brand}
                          </span>
                        )}
                        {produto.featured && (
                          <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
                            Destaque
                          </span>
                        )}
                      </div>

                      <Link href={`/produtos/${produto.slug}`} onClick={() => sessionStorage.setItem("produtos_scroll", String(window.scrollY))}>
                        <h2 className="mt-2.5 line-clamp-2 text-sm font-black leading-5 text-slate-950 transition hover:text-green-700">
                          {produto.name}
                        </h2>
                      </Link>

                      {produto.reference && (
                        <p className="mt-1 text-xs text-slate-400">
                          Ref: {produto.reference}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {emStock ? (
                          <span className="rounded-lg bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
                            Em stock
                          </span>
                        ) : produto.allow_backorder ? (
                          <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                            Por encomenda
                          </span>
                        ) : (
                          <span className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-700">
                            Indisponível
                          </span>
                        )}
                      </div>

                      <div className="mt-auto pt-3">
                        <p className="text-base font-black text-slate-950">
                          {formatarPreco(produto)}
                        </p>

                        {semPreco ? (
                          <Link
                            href={`/contacto?produto=${encodeURIComponent(produto.name)}`}
                            className="mt-2.5 block w-full rounded-lg border border-green-700 px-4 py-2 text-center text-sm font-bold text-green-700 transition hover:bg-green-700 hover:text-white"
                          >
                            Pedir orçamento
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => adicionarAoCarrinho(produto)}
                            disabled={!disponivel}
                            className="mt-2.5 w-full rounded-lg bg-green-700 px-3 py-2 text-sm font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                          >
                            {disponivel ? "Adicionar" : "Indisponível"}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            {renderPaginacao()}
          </>
        )}
      </section>
    </main>
  );
}
