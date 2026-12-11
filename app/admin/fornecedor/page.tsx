"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Tipo = "preco" | "sem_stock" | "com_stock" | "imagem" | "descricao" | "desaparecido";

type Proposta = {
  id: string;
  product_id: string;
  kind: Tipo;
  old_cost: number | null;
  new_cost: number | null;
  old_pvpr: number | null;
  new_pvpr: number | null;
  old_price: number | null;
  suggested_price: number | null;
  old_value: string | null;
  new_value: string | null;
  created_at: string;
  products: {
    id: string;
    slug: string;
    name: string;
    category: string;
    price: number | null;
    image_url: string | null;
    active: boolean;
    mucho_url: string | null;
  } | null;
};

type Execucao = {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  pages_read: number;
  supplier_products_seen: number;
  store_products_matched: number;
  changes_created: number;
  notes: string | null;
  parte: string | null;
};

const NOMES_PARTE: Record<string, string> = {
  consumiveis: "Consumíveis e Impressoras",
  papelaria: "Papelaria",
  tudo: "Catálogo completo",
};

const TIPOS: { id: Tipo; nome: string; explicacao: string }[] = [
  { id: "preco", nome: "Preços", explicacao: "O custo ou o PVPr mudou no fornecedor. Aprovar atualiza o custo e o preço de venda." },
  { id: "sem_stock", nome: "Esgotados", explicacao: "Esgotou no fornecedor sem reposição prevista até fevereiro (os que voltam até fevereiro ficam na loja). Aprovar desativa o produto." },
  { id: "com_stock", nome: "Voltaram", explicacao: "Voltou a ter stock no fornecedor. Confirma o custo e o preço antes de aprovar: aprovar reativa o produto com o preço indicado." },
  { id: "desaparecido", nome: "Desaparecidos", explicacao: "Já não aparece no catálogo do fornecedor. Aprovar desativa o produto." },
  { id: "imagem", nome: "Imagens", explicacao: "Produto sem imagem na loja e com imagem no fornecedor. Aprovar usa a imagem do fornecedor." },
  { id: "descricao", nome: "Descrições", explicacao: "Produto sem descrição. O texto vem em espanhol: revê e traduz antes de aprovar." },
];

const POR_PAGINA = 50;

function euros(v: number | null | undefined) {
  if (v === null || v === undefined) return "—";
  return `${Number(v).toFixed(2).replace(".", ",")}€`;
}

function precoTexto(v: number) {
  return `${v.toFixed(2).replace(".", ",")}€`;
}

function obterEmailsAdmin() {
  return (process.env.NEXT_PUBLIC_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

function dataCurta(d: string | null) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(d));
}

export default function AdminFornecedorPage() {
  const router = useRouter();

  const [aCarregar, setACarregar] = useState(true);
  const [autorizado, setAutorizado] = useState(false);
  const [emailUtilizador, setEmailUtilizador] = useState("");

  const [tipo, setTipo] = useState<Tipo>("preco");
  const [contagens, setContagens] = useState<Record<string, number>>({});
  const [propostas, setPropostas] = useState<Proposta[]>([]);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set());
  const [edicoes, setEdicoes] = useState<Record<string, string>>({});
  const [execucao, setExecucao] = useState<Execucao | null>(null);

  const [aGuardar, setAGuardar] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  const carregarContagens = useCallback(async () => {
    const resultados = await Promise.all(
      TIPOS.map((t) =>
        supabase
          .from("supplier_changes")
          .select("id", { count: "exact", head: true })
          .eq("status", "pendente")
          .eq("kind", t.id)
      )
    );
    const novas: Record<string, number> = {};
    TIPOS.forEach((t, i) => (novas[t.id] = resultados[i].count || 0));
    setContagens(novas);
  }, []);

  const carregarPropostas = useCallback(async (t: Tipo) => {
    const { data, error } = await supabase
      .from("supplier_changes")
      .select(
        "id, product_id, kind, old_cost, new_cost, old_pvpr, new_pvpr, old_price, suggested_price, old_value, new_value, created_at, products(id, slug, name, category, price, image_url, active, mucho_url)"
      )
      .eq("status", "pendente")
      .eq("kind", t)
      .order("created_at", { ascending: false })
      .limit(POR_PAGINA);

    if (error) {
      setErro(`Erro ao carregar propostas: ${error.message}`);
      return;
    }
    const lista = (data || []) as unknown as Proposta[];
    setPropostas(lista);
    setSelecionadas(new Set());
    const iniciais: Record<string, string> = {};
    for (const p of lista) {
      if ((p.kind === "preco" || p.kind === "com_stock") && p.suggested_price !== null) iniciais[p.id] = String(p.suggested_price);
      if (p.kind === "descricao") iniciais[p.id] = p.new_value || "";
    }
    setEdicoes(iniciais);
  }, []);

  useEffect(() => {
    async function iniciar() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/entrar");
        return;
      }

      const email = user.email || "";
      setEmailUtilizador(email);

      if (!obterEmailsAdmin().includes(email.toLowerCase())) {
        setACarregar(false);
        return;
      }
      setAutorizado(true);

      const { data: runs } = await supabase
        .from("supplier_runs")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(1);
      setExecucao((runs?.[0] as Execucao) || null);

      await Promise.all([carregarContagens(), carregarPropostas("preco")]);
      setACarregar(false);
    }
    iniciar();
  }, [router, carregarContagens, carregarPropostas]);

  async function mudarTipo(t: Tipo) {
    setTipo(t);
    setErro("");
    setMensagem("");
    await carregarPropostas(t);
  }

  function alternar(id: string) {
    setSelecionadas((prev) => {
      const nova = new Set(prev);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });
  }

  function alternarTodas() {
    if (selecionadas.size === propostas.length) setSelecionadas(new Set());
    else setSelecionadas(new Set(propostas.map((p) => p.id)));
  }

  function alteracaoProduto(p: Proposta): Record<string, unknown> | string {
    switch (p.kind) {
      case "preco": {
        const preco = Number(String(edicoes[p.id] ?? "").replace(",", "."));
        if (!preco || preco <= 0) return "preço inválido";
        if (p.new_cost && preco < p.new_cost) return "preço abaixo do custo";
        const campos: Record<string, unknown> = {
          price: preco,
          price_text: precoTexto(preco),
          supplier_price: p.new_cost,
          previous_supplier_price: p.old_cost,
        };
        if (p.new_pvpr) campos.pvpr = p.new_pvpr;
        return campos;
      }
      case "sem_stock":
      case "desaparecido":
        return { active: false };
      case "com_stock": {
        if (p.suggested_price === null) return { active: true };
        const preco = Number(String(edicoes[p.id] ?? "").replace(",", "."));
        if (!preco || preco <= 0) return "preço inválido";
        if (p.new_cost && preco < p.new_cost) return "preço abaixo do custo";
        const campos: Record<string, unknown> = { active: true, price: preco, price_text: precoTexto(preco) };
        if (p.new_cost) {
          campos.supplier_price = p.new_cost;
          if (p.old_cost && p.old_cost !== p.new_cost) campos.previous_supplier_price = p.old_cost;
        }
        if (p.new_pvpr) campos.pvpr = p.new_pvpr;
        return campos;
      }
      case "imagem":
        return { image_url: p.new_value };
      case "descricao": {
        const texto = (edicoes[p.id] || "").trim();
        if (texto.length < 20) return "descrição demasiado curta";
        return { description: texto };
      }
      default:
        return "tipo desconhecido";
    }
  }

  async function decidir(aprovar: boolean) {
    const escolhidas = propostas.filter((p) => selecionadas.has(p.id));
    if (escolhidas.length === 0) return;

    setAGuardar(true);
    setErro("");
    setMensagem("");
    const agora = new Date().toISOString();
    const falhas: string[] = [];
    let feitas = 0;

    for (const p of escolhidas) {
      const nome = p.products?.name || p.product_id;

      if (aprovar) {
        const campos = alteracaoProduto(p);
        if (typeof campos === "string") {
          falhas.push(`${nome}: ${campos}`);
          continue;
        }
        const { error } = await supabase.from("products").update(campos).eq("id", p.product_id);
        if (error) {
          falhas.push(`${nome}: ${error.message}`);
          continue;
        }
      }

      const registo: Record<string, unknown> = {
        status: aprovar ? "aprovada" : "rejeitada",
        decided_at: agora,
        decided_by: emailUtilizador,
      };
      if (aprovar && (p.kind === "preco" || (p.kind === "com_stock" && p.suggested_price !== null))) registo.suggested_price = Number(String(edicoes[p.id]).replace(",", "."));
      if (aprovar && p.kind === "descricao") registo.new_value = (edicoes[p.id] || "").trim();

      const { error } = await supabase.from("supplier_changes").update(registo).eq("id", p.id);
      if (error) falhas.push(`${nome}: ${error.message}`);
      else feitas++;
    }

    if (aprovar && feitas > 0) {
      fetch("/api/revalidate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-revalidate-secret": process.env.NEXT_PUBLIC_REVALIDATE_SECRET || "",
        },
        body: JSON.stringify({}),
      }).catch(() => {});
    }

    setMensagem(`${feitas} ${aprovar ? "aprovadas" : "rejeitadas"}.`);
    if (falhas.length) setErro(`Não foi possível tratar: ${falhas.slice(0, 5).join(" · ")}${falhas.length > 5 ? "…" : ""}`);

    await Promise.all([carregarContagens(), carregarPropostas(tipo)]);
    setAGuardar(false);
  }

  if (aCarregar) {
    return (
      <main className="min-h-screen px-6 py-12 text-slate-900">
        <section className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold text-slate-600">A carregar propostas...</p>
        </section>
      </main>
    );
  }

  if (!autorizado) {
    return (
      <main className="min-h-screen px-6 py-12 text-slate-900">
        <section className="mx-auto max-w-4xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-red-600">Acesso restrito</p>
          <h1 className="mt-4 text-3xl font-black">Sem permissão</h1>
          <p className="mt-4 text-slate-600">
            O email <span className="font-bold">{emailUtilizador}</span> não está autorizado.
          </p>
        </section>
      </main>
    );
  }

  const tipoAtual = TIPOS.find((t) => t.id === tipo)!;
  const total = contagens[tipo] || 0;

  return (
    <main className="min-h-screen px-6 py-12 text-slate-900">
      <section className="mx-auto max-w-7xl">
        <a href="/admin" className="text-sm font-bold text-green-700 hover:text-green-800">
          ← Voltar ao painel
        </a>

        <p className="mt-6 text-sm font-bold uppercase tracking-[0.3em] text-green-700">Administração</p>
        <h1 className="mt-3 text-4xl font-black tracking-tight sm:text-5xl">Agente do fornecedor</h1>
        <p className="mt-4 max-w-2xl text-slate-600">
          Ao domingo o agente lê os consumíveis e as impressoras do Muchocartucho, à quarta a papelaria, e deixa aqui o que mudou. Nada muda na loja até aprovares.
        </p>

        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-bold text-slate-500">Última verificação</p>
          {execucao ? (
            <div className="mt-2 text-sm text-slate-700">
              <p>
                <span className="font-bold">{dataCurta(execucao.started_at)}</span> ·{" "}
                {execucao.parte && NOMES_PARTE[execucao.parte] && <>{NOMES_PARTE[execucao.parte]} · </>}
                <span
                  className={
                    execucao.status === "concluida"
                      ? "font-bold text-green-700"
                      : execucao.status === "a_correr"
                      ? "font-bold text-slate-600"
                      : "font-bold text-amber-700"
                  }
                >
                  {execucao.status.replace("_", " ")}
                </span>{" "}
                · {execucao.supplier_products_seen} produtos lidos · {execucao.store_products_matched} da loja ·{" "}
                {execucao.changes_created} propostas
              </p>
              {execucao.notes && <p className="mt-2 whitespace-pre-line text-amber-800">{execucao.notes}</p>}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">O agente ainda não correu.</p>
          )}
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {TIPOS.map((t) => (
            <button
              key={t.id}
              onClick={() => mudarTipo(t.id)}
              className={`rounded-full px-5 py-2 text-sm font-bold transition ${
                tipo === t.id
                  ? "bg-green-700 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:border-green-700 hover:text-green-700"
              }`}
            >
              {t.nome} ({contagens[t.id] || 0})
            </button>
          ))}
        </div>

        <p className="mt-4 text-sm text-slate-600">{tipoAtual.explicacao}</p>

        {mensagem && (
          <p className="mt-4 rounded-2xl bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">{mensagem}</p>
        )}
        {erro && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{erro}</p>}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button
            onClick={alternarTodas}
            disabled={propostas.length === 0}
            className="rounded-full border border-slate-300 bg-white px-5 py-2 text-sm font-bold text-slate-700 disabled:opacity-50"
          >
            {selecionadas.size === propostas.length && propostas.length > 0 ? "Desmarcar todas" : "Marcar todas"}
          </button>
          <button
            onClick={() => decidir(true)}
            disabled={aGuardar || selecionadas.size === 0}
            className="rounded-full bg-green-700 px-5 py-2 text-sm font-bold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            {aGuardar ? "A guardar..." : `Aprovar (${selecionadas.size})`}
          </button>
          <button
            onClick={() => decidir(false)}
            disabled={aGuardar || selecionadas.size === 0}
            className="rounded-full border border-red-300 bg-white px-5 py-2 text-sm font-bold text-red-700 hover:border-red-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Rejeitar ({selecionadas.size})
          </button>
          {total > propostas.length && (
            <span className="text-sm text-slate-500">
              A mostrar {propostas.length} de {total}. As restantes aparecem depois de tratares estas.
            </span>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {propostas.length === 0 && (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              Não há propostas pendentes deste tipo.
            </div>
          )}

          {propostas.map((p) => {
            const prod = p.products;
            const variacao =
              (p.kind === "preco" || p.kind === "com_stock") && p.old_cost && p.new_cost
                ? ((p.new_cost - p.old_cost) / p.old_cost) * 100
                : null;

            return (
              <div
                key={p.id}
                className={`rounded-3xl border bg-white p-5 shadow-sm ${
                  selecionadas.has(p.id) ? "border-green-600" : "border-slate-200"
                }`}
              >
                <div className="flex gap-4">
                  <input
                    type="checkbox"
                    checked={selecionadas.has(p.id)}
                    onChange={() => alternar(p.id)}
                    className="mt-1 h-5 w-5 shrink-0 accent-green-700"
                    aria-label={`Selecionar ${prod?.name || "proposta"}`}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <p className="font-bold">{prod?.name || "Produto removido"}</p>
                      <span className="text-xs text-slate-500">{prod?.category}</span>
                      {prod && !prod.active && <span className="text-xs font-bold text-slate-400">inativo</span>}
                      {prod?.slug && (
                        <a href={`/produtos/${prod.slug}`} target="_blank" className="text-xs font-bold text-green-700">
                          ver na loja
                        </a>
                      )}
                      {prod?.mucho_url && (
                        <a href={prod.mucho_url} target="_blank" className="text-xs font-bold text-slate-500">
                          ver no fornecedor
                        </a>
                      )}
                    </div>

                    {(p.kind === "preco" || (p.kind === "com_stock" && p.suggested_price !== null)) && (
                      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-3 text-sm">
                        <div>
                          <p className="text-xs text-slate-500">Custo</p>
                          <p>
                            {euros(p.old_cost)} → <span className="font-bold">{euros(p.new_cost)}</span>
                            {variacao !== null && (
                              <span className={variacao > 0 ? "ml-2 text-red-600" : "ml-2 text-green-700"}>
                                {variacao > 0 ? "+" : ""}
                                {variacao.toFixed(1)}%
                              </span>
                            )}
                          </p>
                        </div>
                        {(p.old_pvpr || p.new_pvpr) && (
                          <div>
                            <p className="text-xs text-slate-500">PVPr</p>
                            <p>
                              {euros(p.old_pvpr)} → {euros(p.new_pvpr)}
                            </p>
                          </div>
                        )}
                        <div>
                          <p className="text-xs text-slate-500">Preço atual</p>
                          <p>{euros(p.old_price)}</p>
                        </div>
                        <label className="block">
                          <span className="text-xs text-slate-500">
                            {p.kind === "com_stock" ? "Preço ao reativar" : `Novo preço (${p.new_value})`}
                          </span>
                          <input
                            inputMode="decimal"
                            value={edicoes[p.id] ?? ""}
                            onChange={(e) => setEdicoes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            className="mt-1 block w-28 rounded-xl border border-slate-300 px-3 py-2 font-bold"
                          />
                        </label>
                      </div>
                    )}

                    {(p.kind === "sem_stock" || p.kind === "com_stock" || p.kind === "desaparecido") && (
                      <p className="mt-2 text-sm text-slate-700">
                        Fornecedor: <span className="font-bold">{p.new_value}</span>
                      </p>
                    )}

                    {p.kind === "imagem" && p.new_value && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={p.new_value} alt="" className="mt-3 h-28 w-28 rounded-2xl border object-contain" />
                    )}

                    {p.kind === "descricao" && (
                      <textarea
                        value={edicoes[p.id] ?? ""}
                        onChange={(e) => setEdicoes((prev) => ({ ...prev, [p.id]: e.target.value }))}
                        rows={5}
                        className="mt-3 w-full rounded-2xl border border-slate-300 p-3 text-sm"
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
