// Compara o que foi lido no fornecedor com os produtos da loja e cria propostas.
import { sugerirPreco, arred2 } from "./precos.mjs";

export const LIMITE_MUDANCAS_PRECO = 0.4; // mais de 40% de preços mudados = provável bloqueio → não propõe
export const LIMITE_DESAPARECIDOS = 0.05; // mais de 5% desaparecidos = leitura incompleta → não propõe

// Esgotados: se o fornecedor indica reposição ("Mas stock") até esta data, o produto fica na loja.
// Sem data, ou com data depois disto (março em diante), propõe-se desativar.
export const REPOSICAO_ATE = process.env.REPOSICAO_ATE || "2027-02-28";

export function decidirEsgotado(dataStock) {
  if (dataStock && dataStock <= REPOSICAO_ATE) return { manter: true };
  return {
    manter: false,
    texto: dataStock
      ? `sem stock — reposição prevista ${dataStock.split("-").reverse().join("-")}`
      : "sem stock — sem data de reposição",
  };
}

export const idDoUrl = (url) => (String(url || "").match(/\/produc?to\/(\d+)\//) || [])[1] || null;
const semImagem = (url) => !url || !url.trim() || url.includes("produto-sem-imagem") || url.includes("nofoto");
const semDescricao = (d) => !d || d.trim().length < 20;

export function criarPropostas(loja, vistos, completo, notas) {
  const propostas = [];
  const atualizacoes = [];
  const paraDescricao = [];
  const esgotados = []; // ativos sem stock: decidir depois de ler a data "Mas stock"
  let associados = 0;
  const agora = new Date().toISOString();

  const precos = [];
  for (const [id, f] of vistos) {
    const produtos = loja.porId.get(id);
    if (!produtos) continue;
    for (const p of produtos) {
      associados++;
      atualizacoes.push({ id: p.id, supplier_in_stock: f.emStock, supplier_image_url: f.imagem || null, supplier_checked_at: agora });

      const custoAntigo = Number(p.supplier_price) || 0;
      const custoNovo = f.custo;
      const pvprAntigo = p.pvpr != null ? Number(p.pvpr) : null;
      const pvprNovo = f.pvpr;
      const precoAtual = Number(p.price) || 0;
      const mudouCusto = custoNovo > 0 && Math.abs(custoNovo - custoAntigo) >= 0.01;
      const vendeAoPvpr = pvprAntigo != null && Math.abs(precoAtual - pvprAntigo) < 0.02;
      const mudouPvpr = vendeAoPvpr && pvprNovo > 0 && Math.abs(pvprNovo - pvprAntigo) >= 0.01;

      const voltou = f.emStock && !p.active && p.supplier_in_stock === false;
      if (!voltou && custoNovo > 0 && (mudouCusto || mudouPvpr)) {
        const { preco, regra } = sugerirPreco({
          categoria: p.category, custoAntigo, custoNovo, precoAtual, pvprAntigo, pvprNovo,
        });
        precos.push({
          product_id: p.id, kind: "preco",
          old_cost: custoAntigo || null, new_cost: custoNovo,
          old_pvpr: pvprAntigo, new_pvpr: pvprNovo,
          old_price: precoAtual || null, suggested_price: arred2(preco),
          new_value: regra,
        });
      }

      if (!f.emStock && p.active) {
        esgotados.push({ produto: p, url: f.url });
      } else if (voltou) {
        // Voltou ao stock: proposta com custo, PVPr e preço sugerido, para analisar antes de reativar
        const custo = custoNovo > 0 ? custoNovo : custoAntigo;
        const sugestao = custo > 0
          ? sugerirPreco({ categoria: p.category, custoAntigo, custoNovo: custo, precoAtual, pvprAntigo, pvprNovo })
          : null;
        propostas.push({
          product_id: p.id, kind: "com_stock", old_value: "inativo", new_value: "voltou a ter stock",
          old_cost: custoAntigo || null, new_cost: custo || null,
          old_pvpr: pvprAntigo, new_pvpr: pvprNovo || null,
          old_price: precoAtual || null, suggested_price: sugestao ? arred2(sugestao.preco) : null,
        });
      }

      // nunca propor a imagem genérica do fornecedor (nofoto.jpg) como "imagem nova"
      if (semImagem(p.image_url) && f.imagem && !semImagem(f.imagem)) {
        propostas.push({ product_id: p.id, kind: "imagem", old_value: p.image_url || null, new_value: f.imagem });
      }

      if (p.active && semDescricao(p.description)) paraDescricao.push({ produto: p, url: f.url });
    }
  }

  if (associados > 0 && precos.length / associados > LIMITE_MUDANCAS_PRECO) {
    notas.push(`${precos.length} de ${associados} preços mudaram — demasiados, parece leitura errada. Propostas de preço não criadas.`);
  } else {
    propostas.push(...precos);
  }

  if (completo) {
    const desaparecidos = loja.todos.filter((p) => p.active && !vistos.has(idDoUrl(p.mucho_url)));
    const ativos = loja.todos.filter((p) => p.active).length;
    if (desaparecidos.length > ativos * LIMITE_DESAPARECIDOS) {
      notas.push(`${desaparecidos.length} produtos ativos não apareceram no fornecedor — demasiados, não proposto.`);
    } else {
      for (const p of desaparecidos) {
        propostas.push({ product_id: p.id, kind: "desaparecido", old_value: "ativo", new_value: "não encontrado no fornecedor" });
      }
    }
  }

  return { propostas, atualizacoes, paraDescricao, esgotados, associados };
}

// Leitura dividida em partes (ex.: domingo consumíveis, quarta papelaria).
// Um produto ativo só "desapareceu" se não foi visto agora nem na leitura completa
// da outra parte (que começou em `desde`). Assim um produto arrumado noutra categoria
// no fornecedor nunca é dado como desaparecido por engano.
export function propostasDesaparecidos(loja, vistos, desde, notas) {
  const limite = new Date(desde).getTime();
  const desaparecidos = loja.todos.filter((p) => {
    if (!p.active || vistos.has(idDoUrl(p.mucho_url))) return false;
    const visto = p.supplier_checked_at ? new Date(p.supplier_checked_at).getTime() : 0;
    return visto < limite;
  });
  const ativos = loja.todos.filter((p) => p.active).length;
  if (desaparecidos.length > ativos * LIMITE_DESAPARECIDOS) {
    notas.push(`${desaparecidos.length} produtos ativos não apareceram no fornecedor — demasiados, não proposto.`);
    return [];
  }
  return desaparecidos.map((p) => ({
    product_id: p.id, kind: "desaparecido", old_value: "ativo", new_value: "não encontrado no fornecedor",
  }));
}

