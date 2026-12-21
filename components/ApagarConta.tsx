"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { fetchAutenticado } from "@/lib/fetchAutenticado";

const PALAVRA = "APAGAR";

export default function ApagarConta() {
  const router = useRouter();
  const [aberto, setAberto] = useState(false);
  const [confirmacao, setConfirmacao] = useState("");
  const [aApagar, setAApagar] = useState(false);
  const [erro, setErro] = useState("");

  async function apagar() {
    if (confirmacao.trim().toUpperCase() !== PALAVRA) return;
    setAApagar(true);
    setErro("");
    try {
      const resposta = await fetchAutenticado("/api/conta/apagar", { method: "POST" });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok || !dados.success) {
        setErro(dados.error || "Não foi possível apagar a conta. Tente mais tarde.");
        setAApagar(false);
        return;
      }
      await supabase.auth.signOut();
      router.push("/");
    } catch {
      setErro("Não foi possível apagar a conta. Tente mais tarde.");
      setAApagar(false);
    }
  }

  return (
    <section className="mt-8 rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h2 className="text-xl font-black text-slate-950">Apagar conta</h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
        Apaga o seu perfil e os dados de acesso. As encomendas já feitas e as faturas
        ficam guardadas, porque a lei obriga a conservá-las, mas deixam de estar ligadas
        a uma conta. Esta ação não se pode desfazer.
      </p>

      {!aberto ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="mt-5 rounded-lg border border-red-200 bg-white px-5 py-3 text-sm font-bold text-red-700 hover:bg-red-50"
        >
          Apagar a minha conta
        </button>
      ) : (
        <div className="mt-5 max-w-md rounded-2xl border border-red-200 bg-red-50 p-5">
          <label htmlFor="confirmar-apagar" className="text-sm font-bold text-red-900">
            Para confirmar, escreva {PALAVRA}
          </label>
          <input
            id="confirmar-apagar"
            value={confirmacao}
            onChange={(e) => setConfirmacao(e.target.value)}
            autoComplete="off"
            className="mt-2 w-full rounded-lg border border-red-200 bg-white px-4 py-3 text-sm outline-none focus:border-red-400"
          />
          {erro && <p className="mt-3 text-sm font-bold text-red-700">{erro}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={apagar}
              disabled={aApagar || confirmacao.trim().toUpperCase() !== PALAVRA}
              className="rounded-lg bg-red-700 px-5 py-3 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {aApagar ? "A apagar…" : "Apagar conta definitivamente"}
            </button>
            <button
              type="button"
              onClick={() => {
                setAberto(false);
                setConfirmacao("");
                setErro("");
              }}
              className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
