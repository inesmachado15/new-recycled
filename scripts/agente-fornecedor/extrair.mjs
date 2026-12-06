// Funções que correm DENTRO do browser (page.evaluate). Não podem usar nada de fora.
// Seletores iguais aos do scraper 3_scraper_rapido.py, que já funcionou no site.

export function extrairCartoes() {
  const numero = (txt) => {
    const m = (txt || "").match(/(\d+)[,.](\d{2})/);
    return m ? Math.round(parseFloat(`${m[1]}.${m[2]}`) * 100) / 100 : null;
  };

  const resultado = [];
  for (const card of document.querySelectorAll(".linea_prod_rb")) {
    const link = card.querySelector('a[href*="/producto/"], a[href*="/produto/"]');
    if (!link) continue;
    const url = link.href;
    const id = (url.match(/\/produc?to\/(\d+)\//) || [])[1];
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

    const stockTxt = (card.querySelector(".txt_stock_rb")?.textContent || "").toLowerCase();
    const emStock = stockTxt.includes("en stock");

    let imagem = "";
    const estilo = card.querySelector(".caja_img_rb")?.getAttribute("style") || "";
    const mi = estilo.match(/url\(['"]?([^'")]+)['"]?\)/);
    if (mi) imagem = mi[1];

    resultado.push({ id, url, nome, custo, pvpr, emStock, stockTxt: stockTxt.trim(), imagem });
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
