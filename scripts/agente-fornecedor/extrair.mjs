// Funções que correm DENTRO do browser (page.evaluate). Não podem usar nada de fora.
// Seletores iguais aos do scraper 3_scraper_rapido.py, que já funcionou no site.

export function extrairCartoes() {
  const numero = (txt) => {
    const m = (txt || "").replace(/\s/g, "").match(/(\d+(?:\.\d{3})*)[,.](\d{2})/);
    return m ? Math.round(parseFloat(`${m[1].replace(/\./g, "")}.${m[2]}`) * 100) / 100 : null;
  };
  const idDe = (url) => (String(url || "").match(/\/produc?to\/(\d+)\//) || [])[1];
  const resultado = [];

  // Desenho atual do Muchocartucho (dezembro 2026): <article class="cat-tarjeta" data-producto="…">
  for (const card of document.querySelectorAll("article.cat-tarjeta, .cat-tarjeta[data-producto]")) {
    const link = card.querySelector(".cat-tarjeta__nombre a") || card.querySelector("a[href*='/producto/']");
    const url = link ? link.href : "";
    const id = card.getAttribute("data-producto") || idDe(url);
    if (!id) continue;

    const inteiro = (card.querySelector(".cat-precio__entera")?.textContent || "").replace(/[^\d]/g, "");
    const dec = (card.querySelector(".cat-precio__decimales")?.textContent || "00").replace(/[^\d]/g, "");
    const custo = inteiro ? Math.round(parseFloat(`${inteiro}.${(dec + "00").slice(0, 2)}`) * 100) / 100 : null;

    const pvpr = numero(card.querySelector(".cat-datos-precio__pvp")?.textContent);
    const stockEl = card.querySelector(".cat-stock");
    const stockTxt = (stockEl?.textContent || "").trim().toLowerCase();
    const emStock = stockEl ? stockEl.classList.contains("cat-stock--si") || stockTxt.includes("en stock") : false;
    const imagem = card.querySelector(".cat-tarjeta__imagen img")?.getAttribute("src") || "";
    const nome = (card.querySelector(".cat-tarjeta__nombre")?.getAttribute("title") || link?.textContent || "").trim();

    resultado.push({ id, url, nome, custo, pvpr, emStock, stockTxt, imagem });
  }
  if (resultado.length) return resultado;

  // Desenho antigo (usado pelo 3_scraper_rapido.py)
  for (const card of document.querySelectorAll(".linea_prod_rb")) {
    const link = card.querySelector('a[href*="/producto/"], a[href*="/produto/"]');
    if (!link) continue;
    const url = link.href;
    const id = idDe(url);
    if (!id) continue;
    const nome = (card.querySelector(".nombre_prod_rb")?.textContent || "").trim();
    let custo = null;
    const inteiro = card.querySelector(".parte_entera");
    if (inteiro) {
      const i = (inteiro.textContent || "").replace(/[^\d]/g, "");
      const d = (card.querySelector(".parte_decimal")?.textContent || "00").replace(/[^\d]/g, "");
      if (i) custo = Math.round(parseFloat(`${i}.${(d + "00").slice(0, 2)}`) * 100) / 100;
    }
    let pvpr = null;
    for (const el of card.querySelectorAll(".PVPr_rb")) {
      pvpr = numero(el.textContent);
      if (pvpr != null) break;
    }
    const stockTxt = (card.querySelector(".txt_stock_rb")?.textContent || "").toLowerCase().trim();
    const estilo = card.querySelector(".caja_img_rb")?.getAttribute("style") || "";
    const mi = estilo.match(/url\(['"]?([^'")]+)['"]?\)/);
    resultado.push({ id, url, nome, custo, pvpr, emStock: stockTxt.includes("en stock"), stockTxt, imagem: mi ? mi[1] : "" });
  }
  return resultado;
}

export function extrairDescricao() {
  const el = document.querySelector(
    "[class*='descripcion'], [class*='description'], [id*='descripcion']"
  );
  const txt = (el?.innerText || "").replace(/\n{3,}/g, "\n\n").trim();
  return txt.slice(0, 1500);
}

// Data de reposição na página do produto: "Mas stock: 30-01-2027" → "2027-01-30" (ou null)
export function extrairDataStock() {
  const txt = (document.body?.innerText || "").replace(/\s+/g, " ");
  const m = txt.match(/m[aá]s\s*stock\s*:?\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/i);
  if (!m) return null;
  const [, d, mes, ano] = m;
  return `${ano}-${mes.padStart(2, "0")}-${d.padStart(2, "0")}`;
}
