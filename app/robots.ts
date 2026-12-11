import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/conta", "/carrinho", "/finalizar", "/teste-supabase"],
    },
    sitemap: "https://www.new-recycled.pt/sitemap.xml",
  };
}
