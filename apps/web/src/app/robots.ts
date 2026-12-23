import type { MetadataRoute } from "next";

// Buscadores: só as páginas públicas. Área do aluno, admin e API ficam de fora
// (de qualquer jeito exigem login; isto só evita que apareçam em busca).
export default function robots(): MetadataRoute.Robots {
  const base = process.env.BETTER_AUTH_URL;
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/catalogo", "/cadastro", "/entrar", "/termos", "/privacidade", "/cookies"],
      disallow: [
        "/admin",
        "/api",
        "/painel",
        "/cursos",
        "/questoes",
        "/simulados",
        "/anotacoes",
        "/desempenho",
        "/conta",
        "/convite",
      ],
    },
    ...(base ? { sitemap: new URL("/sitemap.xml", base).toString() } : {}),
  };
}
