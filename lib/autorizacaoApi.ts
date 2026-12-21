import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

// Verifica quem está a chamar uma rota /api a partir do token de login
// (header "Authorization: Bearer <token>", enviado por fetchAutenticado).

type Sucesso = { ok: true; userId: string; admin: boolean };
type Falha = { ok: false; resposta: NextResponse };

function negar(status: 401 | 403, mensagem: string): Falha {
  return {
    ok: false,
    resposta: NextResponse.json({ success: false, error: mensagem }, { status }),
  };
}

async function identificar(request: Request): Promise<Sucesso | Falha> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const cabecalho = request.headers.get("authorization") || "";
  const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7).trim() : "";

  if (!url || !anon || !token) return negar(401, "É preciso iniciar sessão.");

  const supabaseUtilizador = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabaseUtilizador.auth.getUser(token);
  if (error || !data.user) return negar(401, "Sessão inválida ou expirada.");

  const { data: admin } = await supabaseUtilizador.rpc("is_admin");

  return { ok: true, userId: data.user.id, admin: admin === true };
}

/** Qualquer pessoa com sessão iniciada. */
export async function exigirSessao(request: Request): Promise<Sucesso | Falha> {
  return identificar(request);
}

/** Só administradores (tabela admin_users). */
export async function exigirAdmin(request: Request): Promise<Sucesso | Falha> {
  const quem = await identificar(request);
  if (!quem.ok) return quem;
  if (!quem.admin) return negar(403, "Sem permissão.");
  return quem;
}

/** O dono do registo (encomenda ou devolução) ou um administrador. */
export async function exigirDonoOuAdmin(
  request: Request,
  tabela: "orders" | "return_requests",
  id: string | null | undefined
): Promise<Sucesso | Falha> {
  const quem = await identificar(request);
  if (!quem.ok) return quem;
  if (quem.admin) return quem;
  if (!id) return negar(403, "Sem permissão.");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chaveServico = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chaveServico) return negar(403, "Sem permissão.");

  const supabaseAdmin = createClient(url, chaveServico, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data } = await supabaseAdmin
    .from(tabela)
    .select("user_id")
    .eq("id", String(id))
    .maybeSingle();

  if (!data || data.user_id !== quem.userId) return negar(403, "Sem permissão.");
  return quem;
}
