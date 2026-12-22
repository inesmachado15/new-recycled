// Dados dos produtos enviados ao Google (página do produto e lista do Merchant Center).

export const BASE_URL = "https://www.new-recycled.pt";

const CATEGORIAS_COM_COMPATIVEIS = ["Toners", "Tinteiros", "Consumíveis"];

/**
 * Marca do fabricante, ou null quando não a sabemos.
 * Num toner ou tinteiro compatível, `brand` é a marca da impressora e não a de
 * quem fez o produto; o Google não aceita que se apresente como sendo dessa marca.
 */
export function marcaDoFabricante(produto: { name: string; brand: string | null; category: string | null }) {
  const marca = produto.brand?.trim();
  if (!marca || /^(gen[eé]rico|sem marca)$/i.test(marca)) return null;
  const compativel =
    CATEGORIAS_COM_COMPATIVEIS.includes(produto.category || "") &&
    /compat[ií]ve[il]|gen[eé]ric|recicla|remanufat/i.test(produto.name);
  return compativel ? null : marca;
}

/** O Muchocartucho usa nofoto.jpg quando não tem fotografia. */
export function temFotografia(imagem: string | null) {
  return Boolean(imagem) && !imagem!.includes("nofoto");
}

/** Imagem a mostrar no site: troca a imagem genérica do fornecedor pelo logótipo da loja. */
export function imagemDoProduto(imagem: string | null) {
  if (!imagem) return null;
  return temFotografia(imagem) ? imagem : "/logotipo.png";
}

/** JSON para pôr dentro de <script type="application/ld+json">. */
export function jsonLd(dados: unknown) {
  return JSON.stringify(dados).replace(/</g, "\\u003c");
}
