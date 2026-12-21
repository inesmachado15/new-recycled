"use client";

import { useState } from "react";

type Props = {
  produtoId: string;
  produtoNome: string;
  disponivel: boolean;
  semPreco: boolean;
  minimo?: number;
};

export default function AddToCartButton({
  produtoId,
  produtoNome,
  disponivel,
  semPreco,
  minimo = 1,
}: Props) {
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");
  const [adicionado, setAdicionado] = useState(false);
  const [quantidadeTexto, setQuantidadeTexto] = useState(String(minimo));

  function adicionarAoCarrinho() {
    setMensagem("");
    setErro("");

    if (!disponivel) {
      setErro("Este produto não está disponível para encomenda.");
      return;
    }

    if (semPreco) {
      setErro("Este produto ainda não tem preço definido.");
      return;
    }

    const pedida = Math.floor(Number(quantidadeTexto));
    if (!Number.isFinite(pedida) || pedida < minimo) {
      setErro(`A quantidade mínima deste produto é ${minimo} unidades.`);
      setQuantidadeTexto(String(minimo));
      return;
    }

    // o fornecedor só vende em múltiplos do mínimo (ex.: 12, 24, 36…)
    const quantidade = Math.ceil(pedida / minimo) * minimo;
    if (quantidade !== pedida) {
      setErro(
        `Este produto vende-se em conjuntos de ${minimo}. Ajustámos para ${quantidade} unidades — confirme e carregue de novo em "Adicionar".`
      );
      setQuantidadeTexto(String(quantidade));
      return;
    }

    let carrinhoAtual: { id: string; quantidade: number }[] = [];

    try {
      carrinhoAtual = JSON.parse(localStorage.getItem("carrinho") || "[]");
    } catch {
      carrinhoAtual = [];
    }

    const itemExistente = carrinhoAtual.find((item) => item.id === produtoId);

    const novoCarrinho = itemExistente
      ? carrinhoAtual.map((item) =>
          item.id === produtoId
            ? { ...item, quantidade: item.quantidade + quantidade }
            : item
        )
      : [...carrinhoAtual, { id: produtoId, quantidade }];

    localStorage.setItem("carrinho", JSON.stringify(novoCarrinho));
    window.dispatchEvent(new Event("storage"));

    setMensagem(`${quantidade}x "${produtoNome}" adicionado ao carrinho.`);
    setAdicionado(true);
    setTimeout(() => setAdicionado(false), 2000);
  }

  return (
    <>
      {mensagem && (
        <p className="mt-4 rounded-2xl bg-green-50 p-4 text-sm font-bold text-green-800">
          {mensagem}
        </p>
      )}
      {erro && (
        <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm font-bold text-red-700">
          {erro}
        </p>
      )}
      {disponivel && !semPreco && (
        <div className="mt-6 flex items-center gap-3">
          <label htmlFor="quantidade" className="text-sm font-bold text-slate-700">
            Quantidade
          </label>
          <input
            id="quantidade"
            type="number"
            inputMode="numeric"
            min={minimo}
            step={minimo}
            value={quantidadeTexto}
            onChange={(e) => setQuantidadeTexto(e.target.value)}
            className="h-11 w-28 rounded-lg border border-slate-300 px-4 text-center text-base font-black"
          />
          {minimo > 1 && (
            <span className="text-sm text-slate-500">
              Vende-se em conjuntos de {minimo} ({minimo}, {minimo * 2}, {minimo * 3}…)
            </span>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={adicionarAoCarrinho}
        disabled={!disponivel || semPreco || adicionado}
        className={`mt-4 w-full rounded-lg px-6 py-4 text-sm font-bold text-white transition disabled:cursor-not-allowed ${
          adicionado
            ? "bg-green-500"
            : "bg-green-700 hover:bg-green-800 disabled:bg-slate-300"
        }`}
      >
        {adicionado
          ? "Adicionado ao carrinho"
          : semPreco
          ? "Sob consulta"
          : disponivel
          ? "Adicionar ao carrinho"
          : "Indisponível"}
      </button>
    </>
  );
}
