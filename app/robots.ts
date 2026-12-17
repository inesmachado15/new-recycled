import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // o feed de produtos (Google Shopping / Merchant Center) tem de ficar acessível
      allow: ["/", "/api/feed.xml"],
      disallow: ["/admin", "/api/", "/conta", "/carrinho", "/finalizar"],
    },
    sitemap: "https://www.new-recycled.pt/sitemap.xml",
  };
}
