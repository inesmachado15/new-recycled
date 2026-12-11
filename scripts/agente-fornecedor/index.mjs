/**
 * Agente do fornecedor — New & Recycled
 *
 * Uma vez por semana:
 *  1. entra no Muchocartucho com a conta de cliente;
 *  2. lê as páginas de listagem (custo, PVPr, stock e imagem de ~20 produtos por página);
 *  3. compara com os produtos da loja (pelo número do produto no mucho_url);
 *  4. cria PROPOSTAS na tabela supplier_changes — não muda preços nem ativa/desativa nada;
 *  5. envia um email com o resumo.
 * A Inês aprova ou rejeita em /admin/fornecedor.
 *
 * Correr no computador:   node scripts/agente-fornecedor/index.mjs
 * Opções:  --teste            só 2 páginas por categoria e nada é gravado
 *          --sem-descricoes   não abre páginas de produto para ir buscar descrições
 *
 * Variáveis (GitHub Secrets ou .env.local):
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, MUCHO_EMAIL, MUCHO_PASSWORD
 *   opcionais: EMAIL_USER, EMAIL_APP_PASSWORD, ADMIN_ORDER_EMAIL, HEADLESS=true, MAX_MINUTOS
 */

import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import nodemailer from "nodemailer";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { extrairCartoes, extrairDescricao, extrairDataStock } from "./extrair.mjs";
import { criarPropostas, idDoUrl, propostasDesaparecidos, decidirEsgotado, REPOSICAO_ATE } from "./comparar.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(__dirname, "..", "..");

const TESTE = process.argv.includes("--teste");
const SEM_DESCRICOES = process.argv.includes("--sem-descricoes");
// --parte=consumiveis (domingo) | --parte=papelaria (quarta) | sem opção = tudo
const PARTE = (process.argv.find((a) => a.startsWith("--parte=")) || "--parte=tudo").split("=")[1];

// ── configuração ─────────────────────────────────────────────────────────────

const BASE = "https://muchocartucho.es";
const LOGIN_URL = `${BASE}/es/login/`;
const CATEGORIAS = [
  { nome: "Consumíveis", url: `${BASE}/es/catalogo/Tinta-Toner/1/`, maxPaginas: 800 },
  { nome: "Equipamento", url: `${BASE}/es/catalogo/impresoras-escaneres/104/`, maxPaginas: 60 },
  { nome: "Papelaria", url: `${BASE}/es/catalogo/papeleria-oficina/113/`, maxPaginas: 1600 },
];
const PARTES = {
  consumiveis: { nome: "Consumíveis e Impressoras", categorias: ["Consumíveis", "Equipamento"], outra: "papelaria" },
  papelaria: { nome: "Papelaria", categorias: ["Papelaria"], outra: "consumiveis" },
  tudo: { nome: "Catálogo completo", categorias: ["Consumíveis", "Equipamento", "Papelaria"], outra: null },
};
if (!PARTES[PARTE]) {
  console.error(`❌ Parte desconhecida: ${PARTE} (usa consumiveis, papelaria ou tudo)`);
  process.exit(1);
}
const CATEGORIAS_DA_PARTE = CATEGORIAS.filter((c) => PARTES[PARTE].categorias.includes(c.nome));

// Ritmo: o Muchocartucho responde 429 "Demasiadas peticiones" se formos depressa demais
const ESPERA_MIN_MS = 6000;
const ESPERA_MAX_MS = 9000;
const PAUSA_CADA_PAGINAS = 60;
const PAUSA_MS = 3 * 60000;
const ESPERAS_BLOQUEIO_MIN = [5, 10, 20, 30]; // depois disto desiste (≈ 1 hora)
const MAX_ERROS_SEGUIDOS = 10;
const MAX_DATAS_STOCK = 250; // páginas de produto abertas por leitura para ler a data "Mas stock"
const MAX_DESCRICOES = 25; // páginas de produto abertas por semana para descrições em falta

const SINAIS_BLOQUEIO = [
  "acceso restringido", "volumen elevado", "acceso denegado", "access denied",
  "captcha", "demasiadas solicitudes", "too many requests", "you have been blocked",
  "has sido bloqueado",
];

// ── utilitários ──────────────────────────────────────────────────────────────

function carregarEnvLocal() {
  const ficheiro = path.join(RAIZ, ".env.local");
  if (!existsSync(ficheiro)) return;
  for (const linha of readFileSync(ficheiro, "utf-8").split("\n")) {
    const t = linha.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (k && process.env[k] === undefined) process.env[k] = v;
  }
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const esperaAleatoria = () => esperar(ESPERA_MIN_MS + Math.random() * (ESPERA_MAX_MS - ESPERA_MIN_MS));

function log(...args) {
  console.log(new Date().toISOString().slice(11, 19), ...args);
}

function emLotes(lista, tamanho) {
  const lotes = [];
  for (let i = 0; i < lista.length; i += tamanho) lotes.push(lista.slice(i, i + tamanho));
  return lotes;
}

// ── Supabase ─────────────────────────────────────────────────────────────────

async function carregarProdutosLoja(supabase) {
  const todos = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, category, price, pvpr, supplier_price, active, image_url, description, mucho_url, supplier_in_stock, supplier_image_url, supplier_checked_at")
      .not("mucho_url", "is", null)
      .order("id")
      .range(offset, offset + 999);
    if (error) throw new Error(`Erro a ler produtos: ${error.message}`);
    todos.push(...data);
    if (data.length < 1000) break;
  }
  const porId = new Map();
  for (const p of todos) {
    const id = idDoUrl(p.mucho_url);
    if (!id) continue;
    if (!porId.has(id)) porId.set(id, []);
    porId.get(id).push(p);
  }
  return { todos, porId };
}

// ── browser ──────────────────────────────────────────────────────────────────

async function abrirBrowser() {
  const headless = process.env.HEADLESS === "true";
  const browser = await chromium.launch({ headless });
  const context = await browser.newContext({
    locale: "es-ES",
    viewport: { width: 1280, height: 900 },
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  });
  // Não descarregar imagens, vídeos nem tipos de letra: menos pedidos ao fornecedor
  // (o endereço da imagem continua a ser lido do HTML)
  await context.route("**/*", (route) =>
    ["image", "media", "font"].includes(route.request().resourceType()) ? route.abort() : route.continue()
  );
  const page = await context.newPage();
  return { browser, page };
}

async function fazerLogin(page, email, password) {
  await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 45000 });
  await esperar(1500);
  // aceitar só o necessário no aviso de cookies, se aparecer
  await page.evaluate(() => {
    for (const b of document.querySelectorAll("button, a")) {
      const t = (b.textContent || "").toLowerCase();
      if (t.includes("rechazar") || t.includes("solo necesarias") || t.includes("aceptar") || t.includes("accept")) {
        b.click();
        break;
      }
    }
  }).catch(() => {});
  await esperar(800);

  await page.locator("input[type='email'], input[name='email'], #email").first().fill(email);
  await page.locator("input[type='password'], input[name='password'], #password").first().fill(password);
  await Promise.all([
    page.waitForLoadState("domcontentloaded").catch(() => {}),
    page.locator("button[type='submit'], input[type='submit']").first().click(),
  ]);
  await esperar(3000);

  if (page.url().toLowerCase().includes("/login")) {
    throw new Error("Login no Muchocartucho falhou — confirma MUCHO_EMAIL e MUCHO_PASSWORD.");
  }
  const textoConta = (await page.content()).toLowerCase();
  const pareceLogado = /cerrar sesi[oó]n|mi cuenta|terminar sess[aã]o|minha conta|logout|salir/.test(textoConta);
  log(`✅ Formulário de login enviado (url: ${page.url()}, sinais de sessão: ${pareceLogado ? "sim" : "não"})`);
  if (!pareceLogado) await guardarDiagnostico(page, "depois-do-login");
}

function urlPagina(base, n) {
  return n === 1 ? base : `${base}pagina_${n}/`;
}

let diagnosticos = 0;

async function guardarDiagnostico(page, nome) {
  if (diagnosticos >= 4) return;
  diagnosticos++;
  try {
    const pasta = path.join(RAIZ, "agente-output");
    mkdirSync(pasta, { recursive: true });
    writeFileSync(path.join(pasta, `${nome}.html`), await page.content());
    await page.screenshot({ path: path.join(pasta, `${nome}.png`), fullPage: true });
    log(`  🔍 diagnóstico guardado: ${nome} (url: ${page.url()}, título: ${await page.title()})`);
  } catch (e) {
    log(`  (não foi possível guardar diagnóstico: ${e.message})`);
  }
}

async function lerPagina(page, url, nomeDiagnostico) {
  const resp = await page.goto(url, { waitUntil: "networkidle", timeout: 60000 }).catch(async () =>
    page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 })
  );
  await page.waitForSelector("article.cat-tarjeta, .linea_prod_rb", { timeout: 15000 }).catch(() => {});
  const status = resp ? resp.status() : 0;
  const html = (await page.content()).toLowerCase();
  if (page.url().includes("/login") || (html.includes("iniciar sesión") && !html.includes("parte_entera"))) {
    await guardarDiagnostico(page, `sessao-${nomeDiagnostico}`);
    return { estado: "sessao" };
  }
  if ([403, 429, 503].includes(status) || SINAIS_BLOQUEIO.some((s) => html.includes(s))) {
    await guardarDiagnostico(page, `bloqueio-${nomeDiagnostico}`);
    // a página 429 diz quanto esperar: "Espera 13 minutos antes de volver a intentarlo"
    const m = html.match(/espera\s+(\d+)\s+minuto/);
    return { estado: "bloqueio", status, minutos: m ? Number(m[1]) : null };
  }
  const cartoes = await page.evaluate(extrairCartoes);
  if (cartoes.length === 0) {
    const n = await page.evaluate(() => ({
      linhas: document.querySelectorAll("article.cat-tarjeta, .linea_prod_rb").length,
      links: document.querySelectorAll('a[href*="/producto/"]').length,
    }));
    log(`  ⚠ 0 produtos (status ${status}, cartões=${n.linhas}, links de produto=${n.links})`);
    await guardarDiagnostico(page, `vazia-${nomeDiagnostico}`);
  }
  return { estado: "ok", cartoes };
}

// ── leitura do catálogo do fornecedor ────────────────────────────────────────

async function lerFornecedor(page, prazo) {
  const vistos = new Map();
  let paginas = 0;
  let completo = true;
  const notas = [];

  for (const cat of CATEGORIAS_DA_PARTE) {
    const maxPaginas = TESTE ? 2 : cat.maxPaginas;
    let errosSeguidos = 0;
    let bloqueiosSeguidos = 0;
    let semNovos = 0;
    let fimNatural = false;
    log(`📂 ${cat.nome}`);

    for (let n = 1; n <= maxPaginas; n++) {
      if (Date.now() > prazo) {
        notas.push(`Tempo esgotado em ${cat.nome}, página ${n}.`);
        completo = false;
        return { vistos, paginas, completo, notas };
      }

      let r;
      try {
        r = await lerPagina(page, urlPagina(cat.url, n), `${cat.nome}-p${n}`.replace(/[^\w-]/g, ""));
      } catch (e) {
        r = { estado: "erro", erro: e.message };
      }

      if (r.estado === "sessao") {
        notas.push(`Sessão terminou em ${cat.nome}, página ${n}.`);
        completo = false;
        return { vistos, paginas, completo, notas };
      }

      if (r.estado === "bloqueio") {
        log(`  ⚠ página ${n}: bloqueio ${r.status || ""}${r.minutos ? ` (o fornecedor pede ${r.minutos} min)` : ""}`);
        if (bloqueiosSeguidos >= ESPERAS_BLOQUEIO_MIN.length) {
          notas.push(`Bloqueado pelo fornecedor em ${cat.nome}, página ${n}, mesmo depois de esperar cerca de 1 hora.`);
          completo = false;
          return { vistos, paginas, completo, notas };
        }
        // espera o que o fornecedor pede (+2 min de margem), ou a próxima espera da lista
        const pedido = r.minutos ? r.minutos + 2 : 0;
        const minutos = Math.max(pedido, ESPERAS_BLOQUEIO_MIN[bloqueiosSeguidos++]);
        if (Date.now() + minutos * 60000 > prazo) {
          notas.push(`Bloqueado em ${cat.nome}, página ${n}, sem tempo para esperar mais.`);
          completo = false;
          return { vistos, paginas, completo, notas };
        }
        log(`  ⏸ a esperar ${minutos} min antes de tentar outra vez`);
        await esperar(minutos * 60000);
        n--; // volta a tentar a mesma página
        continue;
      }

      if (r.estado !== "ok") {
        errosSeguidos++;
        log(`  ⚠ página ${n}: ${r.estado} ${r.status || r.erro || ""}`);
        if (errosSeguidos >= MAX_ERROS_SEGUIDOS) {
          notas.push(`${MAX_ERROS_SEGUIDOS} erros seguidos em ${cat.nome}, página ${n}.`);
          completo = false;
          return { vistos, paginas, completo, notas };
        }
        await esperar(10000);
        n--; // volta a tentar a mesma página
        continue;
      }

      errosSeguidos = 0;
      bloqueiosSeguidos = 0;
      paginas++;
      if (!TESTE && paginas % PAUSA_CADA_PAGINAS === 0) {
        log(`  ☕ pausa de ${PAUSA_MS / 60000} min (${paginas} páginas lidas)`);
        await esperar(PAUSA_MS);
      }
      if (r.cartoes.length === 0) {
        fimNatural = true;
        break;
      }

      let novos = 0;
      for (const c of r.cartoes) {
        if (!vistos.has(c.id)) {
          vistos.set(c.id, c);
          novos++;
        }
      }
      if (n % 25 === 0) log(`  página ${n} — ${vistos.size} produtos lidos`);

      semNovos = novos === 0 ? semNovos + 1 : 0;
      if (semNovos >= 3) {
        fimNatural = true;
        break;
      }
      await esperaAleatoria();
    }

    if (!fimNatural && !TESTE) {
      notas.push(`${cat.nome}: chegou ao limite de ${maxPaginas} páginas sem ver o fim.`);
      completo = false;
    }
  }

  // Como no scraper antigo: o mesmo custo alto repetido muitas vezes indica página de bloqueio
  const contagem = new Map();
  for (const c of vistos.values()) {
    if (c.custo > 30) contagem.set(c.custo, (contagem.get(c.custo) || 0) + 1);
  }
  let anulados = 0;
  for (const c of vistos.values()) {
    if (c.custo > 30 && contagem.get(c.custo) > 5) {
      c.custo = null;
      anulados++;
    }
  }
  if (anulados) notas.push(`${anulados} custos ignorados por parecerem repetidos/suspeitos.`);

  return { vistos, paginas, completo: completo && !TESTE, notas };
}

// Esgotados: abre a página de cada produto para ler "Mas stock". Reposição até fevereiro → fica na loja;
// sem data ou depois → proposta de desativar. Os que não der tempo para ler não geram proposta.
async function decidirEsgotados(page, lista, propostas, atualizacoes, notas, prazo) {
  let mantidos = 0, propostos = 0, porLer = 0;
  const mantidosIds = [];
  const porId = new Map(atualizacoes.map((a) => [a.id, a]));
  for (const [i, { produto, url }] of lista.entries()) {
    if (i >= MAX_DATAS_STOCK || Date.now() > prazo) { porLer = lista.length - i; break; }
    let data;
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      data = await page.evaluate(extrairDataStock);
    } catch {
      porLer++;
      await esperaAleatoria();
      continue;
    }
    const atualizacao = porId.get(produto.id);
    if (atualizacao) atualizacao.supplier_restock_date = data;
    const decisao = decidirEsgotado(data);
    if (decisao.manter) { mantidos++; mantidosIds.push(produto.id); }
    else {
      propostas.push({ product_id: produto.id, kind: "sem_stock", old_value: "ativo", new_value: decisao.texto });
      propostos++;
    }
    await esperaAleatoria();
  }
  if (porLer) notas.push(`${porLer} produtos esgotados ficaram por verificar (data de reposição) — ficam para a próxima leitura.`);
  log(`📅 Esgotados: ${mantidos} ficam (reposição até ${REPOSICAO_ATE}), ${propostos} propostos para desativar, ${porLer} por ler`);
  return mantidosIds;
}

async function buscarDescricoes(page, lista, propostas) {
  let n = 0;
  for (const { produto, url } of lista.slice(0, MAX_DESCRICOES)) {
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      const texto = await page.evaluate(extrairDescricao);
      if (texto && texto.length >= 20) {
        propostas.push({ product_id: produto.id, kind: "descricao", old_value: produto.description || null, new_value: texto });
        n++;
      }
    } catch {
      // ignora e segue para o próximo
    }
    await esperaAleatoria();
  }
  return n;
}

async function gravar(supabase, runId, propostas, atualizacoes, mantidosIds = []) {
  // estado visto no fornecedor (colunas próprias do agente)
  for (const lote of emLotes(atualizacoes, 25)) {
    await Promise.all(
      lote.map(({ id, ...campos }) => supabase.from("products").update(campos).eq("id", id))
    );
  }

  // propostas antigas pendentes do mesmo produto/tipo ficam substituídas
  const porTipo = new Map();
  for (const p of propostas) {
    if (!porTipo.has(p.kind)) porTipo.set(p.kind, []);
    porTipo.get(p.kind).push(p.product_id);
  }
  for (const [kind, ids] of porTipo) {
    for (const lote of emLotes(ids, 200)) {
      const { error } = await supabase
        .from("supplier_changes")
        .update({ status: "substituida", decided_at: new Date().toISOString(), decided_by: "agente" })
        .eq("status", "pendente").eq("kind", kind).in("product_id", lote);
      if (error) throw new Error(`Erro a substituir propostas: ${error.message}`);
    }
  }

  // esgotados com reposição até fevereiro: retirar propostas antigas de desativar
  for (const lote of emLotes(mantidosIds, 200)) {
    const { error } = await supabase
      .from("supplier_changes")
      .update({ status: "substituida", decided_at: new Date().toISOString(), decided_by: "agente" })
      .eq("status", "pendente").eq("kind", "sem_stock").in("product_id", lote);
    if (error) throw new Error(`Erro a retirar propostas de esgotados: ${error.message}`);
  }

  for (const lote of emLotes(propostas.map((p) => ({ ...p, run_id: runId })), 500)) {
    const { error } = await supabase.from("supplier_changes").insert(lote);
    if (error) throw new Error(`Erro a gravar propostas: ${error.message}`);
  }
}

async function enviarResumo({ estado, resumo, notas, erro }) {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_APP_PASSWORD;
  if (!user || !pass) {
    log("(sem EMAIL_USER/EMAIL_APP_PASSWORD — resumo por email não enviado)");
    return;
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.new-recycled.pt";
  const para = process.env.ADMIN_ORDER_EMAIL || user;
  const linhas = erro
    ? [`O agente parou com um erro: ${erro}`]
    : [
        `Produtos lidos no fornecedor: ${resumo.vistos}`,
        `Produtos da loja encontrados: ${resumo.associados}`,
        `Novas propostas: ${resumo.total}`,
        ...Object.entries(resumo.porTipo).map(([k, v]) => `  • ${k}: ${v}`),
      ];
  if (notas.length) linhas.push("", "Notas:", ...notas.map((n) => `  • ${n}`));
  linhas.push("", `Rever e aprovar: ${site}/admin/fornecedor`);

  const transporte = nodemailer.createTransport({
    host: process.env.EMAIL_HOST || "smtp.gmail.com",
    port: Number(process.env.EMAIL_PORT || 465),
    secure: (process.env.EMAIL_SECURE || "true") === "true",
    auth: { user, pass },
  });
  await transporte.sendMail({
    from: `Agente New & Recycled <${user}>`,
    to: para,
    subject: erro
      ? `⚠️ Agente do fornecedor (${PARTES[PARTE].nome}): erro`
      : `Agente do fornecedor (${PARTES[PARTE].nome}): ${resumo.total} propostas (${estado})`,
    text: linhas.join("\n"),
  });
  log(`📧 Resumo enviado para ${para}`);
}

// ── main ─────────────────────────────────────────────────────────────────────

async function main() {
  carregarEnvLocal();
  const obrigatorias = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "MUCHO_EMAIL", "MUCHO_PASSWORD"];
  const faltam = obrigatorias.filter((k) => !process.env[k]);
  if (faltam.length) {
    console.error(`❌ Faltam variáveis: ${faltam.join(", ")}`);
    process.exit(1);
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const prazo = Date.now() + Number(process.env.MAX_MINUTOS || 320) * 60000;
  const notas = [];
  let runId = null;
  let browser;

  if (TESTE) log("🧪 Modo teste — 2 páginas por categoria, nada é gravado");
  log(`🧩 Parte: ${PARTES[PARTE].nome}`);

  try {
    if (!TESTE) {
      const { data, error } = await supabase.from("supplier_runs").insert({ parte: PARTE }).select("id").single();
      if (error) throw new Error(`Erro a registar execução: ${error.message}`);
      runId = data.id;
    }

    const loja = await carregarProdutosLoja(supabase);
    log(`🏪 ${loja.todos.length} produtos da loja com ligação ao Muchocartucho`);

    const b = await abrirBrowser();
    browser = b.browser;
    await fazerLogin(b.page, process.env.MUCHO_EMAIL, process.env.MUCHO_PASSWORD);

    const leitura = await lerFornecedor(b.page, prazo);
    notas.push(...leitura.notas);
    log(`📦 ${leitura.vistos.size} produtos lidos em ${leitura.paginas} páginas (completo: ${leitura.completo})`);

    const { propostas, atualizacoes, paraDescricao, esgotados, associados } = criarPropostas(
      loja, leitura.vistos, PARTE === "tudo" && leitura.completo, notas
    );

    // Desaparecidos numa leitura por partes: só quando esta parte e a outra (últimos 8 dias) ficaram completas
    if (PARTE !== "tudo" && leitura.completo && !TESTE) {
      const oitoDias = new Date(Date.now() - 8 * 86400000).toISOString();
      const { data: outra, error } = await supabase
        .from("supplier_runs").select("started_at")
        .eq("parte", PARTES[PARTE].outra).eq("status", "concluida").gte("started_at", oitoDias)
        .order("started_at", { ascending: false }).limit(1);
      if (error) throw new Error(`Erro a ler execuções anteriores: ${error.message}`);
      if (outra?.length) {
        propostas.push(...propostasDesaparecidos(loja, leitura.vistos, outra[0].started_at, notas));
      } else {
        notas.push(`Desaparecidos: ficam para quando a parte ${PARTES[PARTES[PARTE].outra].nome} também tiver uma leitura completa.`);
      }
    }

    const mantidosIds = esgotados.length
      ? await decidirEsgotados(b.page, esgotados, propostas, atualizacoes, notas, prazo)
      : [];

    if (!SEM_DESCRICOES && paraDescricao.length && Date.now() < prazo) {
      const n = await buscarDescricoes(b.page, paraDescricao, propostas);
      log(`📝 ${n} descrições encontradas (${paraDescricao.length} produtos ativos sem descrição)`);
    }
    await browser.close();
    browser = null;

    const porTipo = {};
    for (const p of propostas) porTipo[p.kind] = (porTipo[p.kind] || 0) + 1;
    const resumo = { vistos: leitura.vistos.size, associados, total: propostas.length, porTipo };
    log("📊", JSON.stringify(resumo));

    mkdirSync(path.join(RAIZ, "agente-output"), { recursive: true });
    writeFileSync(
      path.join(RAIZ, "agente-output", "propostas.json"),
      JSON.stringify({ resumo, notas, propostas }, null, 2)
    );

    if (TESTE) {
      log("🧪 Teste concluído — ver agente-output/propostas.json");
      return;
    }

    await gravar(supabase, runId, propostas, atualizacoes, mantidosIds);
    const estado = leitura.completo ? "concluida" : "incompleta";
    await supabase.from("supplier_runs").update({
      finished_at: new Date().toISOString(), status: estado,
      pages_read: leitura.paginas, supplier_products_seen: leitura.vistos.size,
      store_products_matched: associados, changes_created: propostas.length,
      notes: notas.join("\n") || null,
    }).eq("id", runId);

    await enviarResumo({ estado, resumo, notas });
    log("✅ Concluído");
  } catch (e) {
    console.error("❌", e.message);
    if (browser) await browser.close().catch(() => {});
    if (runId) {
      await supabase.from("supplier_runs").update({
        finished_at: new Date().toISOString(), status: "erro", notes: [e.message, ...notas].join("\n"),
      }).eq("id", runId);
    }
    if (!TESTE) await enviarResumo({ estado: "erro", resumo: null, notas, erro: e.message }).catch(() => {});
    process.exit(1);
  }
}

main();
