import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // o feed de produtos e as imagens com fundo branco (Google Merchant Center) têm de ficar acessíveis
      allow: ["/", "/api/feed.xml", "/api/imagem-google/"],
      disallow: ["/admin", "/api/", "/conta", "/carrinho", "/finalizar"],
    },
    sitemap: "https://www.new-recycled.pt/sitemap.xml",
  };
}
