// Regras de preço do agente do fornecedor.
// Ideia: manter a forma como cada produto já está a ser vendido.
//  - Se o preço de venda é igual ao PVPr do fornecedor (caso da papelaria), segue o novo PVPr.
//  - Caso contrário, mantém a mesma relação preço/custo que o produto tem hoje.
//  - Sem histórico, usa a regra base da loja: custo × (1 + margem) × 1,23 (IVA),
//    com 30% nos consumíveis e 10% nas impressoras; papelaria segue o PVPr.
// Nunca sugere menos do que custo × 1,10.

export const MARGEM_MINIMA = 0.10;
const IVA = 1.23;
const MARGENS_PADRAO = { Tinteiros: 0.30, Toners: 0.30, "Consumíveis": 0.30, Impressoras: 0.10 };
const MARGEM_PADRAO = 0.30;

export function arred2(x) {
  return Math.round(x * 100) / 100;
}

// Menor preço terminado em ,99 que não fica abaixo de x
export function terminar99(x) {
  let p = Math.ceil(x) - 0.01;
  if (p < x - 1e-9) p += 1;
  return arred2(p);
}

export function precoTexto(preco) {
  return preco.toFixed(2).replace(".", ",") + "€";
}

function quase(a, b) {
  return a != null && b != null && Math.abs(Number(a) - Number(b)) < 0.02;
}

export function sugerirPreco({ categoria, custoAntigo, custoNovo, precoAtual, pvprAntigo, pvprNovo }) {
  const minimo = custoNovo * (1 + MARGEM_MINIMA);
  const comMinimo = (preco) => (preco >= minimo ? arred2(preco) : terminar99(minimo));

  // 1) Produto vendido ao PVPr → acompanha o PVPr novo
  if (pvprNovo > 0 && quase(precoAtual, pvprAntigo)) {
    return { preco: comMinimo(pvprNovo), regra: "pvpr" };
  }

  // 2) Mantém a relação preço/custo atual (e o mesmo tipo de arredondamento)
  if (custoAntigo > 0 && precoAtual > 0) {
    const fator = precoAtual / custoAntigo;
    const acabaEm99 = Math.round(precoAtual * 100) % 100 === 99;
    const bruto = custoNovo * fator;
    return {
      preco: comMinimo(acabaEm99 ? terminar99(bruto) : arred2(bruto)),
      regra: `fator ${fator.toFixed(2)}`,
    };
  }

  // 3) Sem histórico → papelaria ao PVPr; resto custo × (1 + margem) × IVA
  if (categoria === "Papelaria" && pvprNovo > 0) {
    return { preco: comMinimo(pvprNovo), regra: "pvpr" };
  }
  const margem = MARGENS_PADRAO[categoria] ?? MARGEM_PADRAO;
  return {
    preco: comMinimo(arred2(custoNovo * (1 + margem) * IVA)),
    regra: `margem ${Math.round(margem * 100)}% + IVA`,
  };
}
