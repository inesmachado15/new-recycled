"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  buscarProdutos,
  categorias,
  categoriasComTipo,
  construirUrl,
  disponibilidades,
  filtrosPorOmissao,
  lerEstadoDoUrl,
  marcas,
  ordenacoes,
  PRODUTOS_POR_PAGINA,
  tiposCartuchoToner,
  tituloDaLista,
  tituloDoSeparador,
  type Filtros,
  type Produto,
  type ResultadoProdutos,
} from "@/lib/catalogo";
import { imagemDoProduto } from "@/lib/dadosGoogle";

type CarrinhoItem = {
  id: string;
  quantidade: number;
};

function formatarPreco(produto: Produto) {
  if (produto.price_text) return produto.price_text;
  if (produto.price === null) return "Sob consulta";
  return `${Number(produto.price).toFixed(2).replace(".", ",")}€`;
}

function produtoDisponivel(produto: Produto) {
  return produto.stock > 0 || produto.allow_backorder;
}

export default function ListaProdutos({ inicial }: { inicial: ResultadoProdutos }) {
  return (
    <Suspense>
      <ProdutosConteudo inicial={inicial} />
    </Suspense>
  );
}

function ProdutosConteudo({ inicial }: { inicial: ResultadoProdutos }) {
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

  // a lista que veio do servidor serve até o browser ter a sua própria resposta
  const [resultadoBrowser, setResultado] = useState<ResultadoProdutos>(inicial);
  const resultado =
    resultadoBrowser.chave !== chave && inicial.chave === chave ? inicial : resultadoBrowser;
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

  // os filtros mudam o endereço sem passar pelo Next, por isso o título muda aqui
  const tituloSeparador = `${tituloDoSeparador(filtros, pagina)} | New & Recycled`;
  useEffect(() => {
    document.title = tituloSeparador;
  }, [tituloSeparador]);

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
    // o fornecedor só vende em múltiplos do mínimo (ex.: 12, 24, 36…)
    const minimo = Math.max(1, produto.min_order_qty || 1);

    let novoCarrinho: CarrinhoItem[];

    if (itemExistente) {
      novoCarrinho = carrinhoAtual.map((item) =>
        item.id === produto.id
          ? { ...item, quantidade: (Math.floor(item.quantidade / minimo) + 1) * minimo }
          : item
      );
    } else {
      novoCarrinho = [
        ...carrinhoAtual,
        { id: produto.id, quantidade: minimo },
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
            <h1 className="text-4xl font-black tracking-tight">
              {tituloDaLista(filtros)}
            </h1>

            <p className="mt-3 max-w-4xl text-base leading-7 text-slate-600">
              Encontre toners, tinteiros, consumíveis e papelaria

            </p>
          </div>

          <Link
            href="/carrinho"
            className="rounded-lg bg-green-700 px-6 py-2.5 text-center text-sm font-bold text-white transition hover:bg-green-800"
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
              <span className="px-1 text-[11px] font-bold text-slate-400">Pesquisa</span>
              <input
                value={pesquisaInput}
                onChange={(event) => setPesquisaInput(event.target.value)}
                placeholder="Nome, marca ou referência..."
                className="rounded-2xl border border-slate-300 px-4 py-2 text-sm outline-none transition focus:border-green-700"
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="px-1 text-[11px] font-bold text-slate-400">Categoria</span>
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
              <span className="px-1 text-[11px] font-bold text-slate-400">Marca</span>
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
              <span className="px-1 text-[11px] font-bold text-slate-400">Disponibilidade</span>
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
              <span className="px-1 text-[11px] font-bold text-slate-400">Ordenar</span>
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
            <h2 className="text-2xl font-black">
              {pagina > 1 ? "Esta página não existe." : "Nenhum produto encontrado."}
            </h2>

            <p className="mt-3 text-sm text-slate-500">
              {pagina > 1
                ? "A lista tem menos páginas. Volte à primeira página para ver os produtos."
                : "Tente limpar os filtros ou pesquisar por outro termo."}
            </p>

            <button
              type="button"
              onClick={pagina > 1 ? () => mudarFiltros({}) : limparFiltros}
              className="mt-5 rounded-lg bg-green-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-green-800"
            >
              {pagina > 1 ? "Ver a primeira página" : "Limpar filtros"}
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
                          src={imagemDoProduto(produto.image_url)!}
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
