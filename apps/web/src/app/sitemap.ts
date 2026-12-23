import type { MetadataRoute } from "next";

// Páginas públicas. O endereço vem de BETTER_AUTH_URL (o domínio do site).
export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.BETTER_AUTH_URL;
  if (!base) return [];
  return ["/", "/catalogo", "/cadastro", "/entrar", "/termos", "/privacidade", "/cookies"].map((caminho) => ({
    url: new URL(caminho, base).toString(),
    changeFrequency: caminho === "/catalogo" ? "daily" : "monthly",
    priority: caminho === "/" ? 1 : caminho === "/catalogo" ? 0.9 : 0.3,
  }));
}
