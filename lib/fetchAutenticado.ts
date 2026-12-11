import { supabase } from "@/lib/supabaseClient";

// fetch() que envia o token de login, para as rotas /api protegidas.
export async function fetchAutenticado(url: string, init: RequestInit = {}) {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  const token = data.session?.access_token;
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}
