import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { exigirSessao } from "@/lib/autorizacaoApi";

// Apaga a conta de quem tem a sessão iniciada (direito ao apagamento, RGPD).
// As encomendas ficam guardadas sem ligação à conta (user_id passa a null),
// porque as faturas têm de ser conservadas por lei.
// Não apaga se houver encomendas em curso ou pedidos de devolução, porque
// apagar a conta apagaria também os pedidos de devolução.

const ESTADOS_FINAIS = ["Entregue", "Devolvido", "Cancelado"];

export async function POST(request: Request) {
  const quem = await exigirSessao(request);
  if (!quem.ok) return quem.resposta;

  if (quem.admin) {
    return NextResponse.json(
      { success: false, error: "Contas de administrador não se apagam por aqui." },
      { status: 403 }
    );
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chaveServico = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chaveServico) {
    return NextResponse.json(
      { success: false, error: "Não foi possível apagar a conta. Tente mais tarde." },
      { status: 500 }
    );
  }

  const supabaseAdmin = createClient(url, chaveServico, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: encomendas, error: erroEncomendas } = await supabaseAdmin
    .from("orders")
    .select("id, status")
    .eq("user_id", quem.userId);

  const { count: devolucoes, error: erroDevolucoes } = await supabaseAdmin
    .from("return_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", quem.userId);

  if (erroEncomendas || erroDevolucoes) {
    return NextResponse.json(
      { success: false, error: "Não foi possível apagar a conta. Tente mais tarde." },
      { status: 500 }
    );
  }

  const emCurso = (encomendas || []).filter(
    (e) => !ESTADOS_FINAIS.includes(String(e.status || ""))
  );

  if (emCurso.length > 0 || (devolucoes || 0) > 0) {
    return NextResponse.json(
      {
        success: false,
        bloqueado: true,
        error:
          emCurso.length > 0
            ? "Tem encomendas em curso. Pode apagar a conta depois de serem entregues, ou peça-nos por email."
            : "Tem pedidos de devolução associados à conta. Para apagar a conta, peça-nos por email.",
      },
      { status: 409 }
    );
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(quem.userId);
  if (error) {
    return NextResponse.json(
      { success: false, error: "Não foi possível apagar a conta. Tente mais tarde." },
      { status: 500 }
    );
  }

  return NextResponse.json({ success: true });
}
