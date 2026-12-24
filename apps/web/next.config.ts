import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// O .env fica na raiz do monorepo (um só para o banco e para o app).
// No Railway não existe arquivo: as variáveis vêm do painel do serviço.
const envDaRaiz = path.resolve(import.meta.dirname, "../../.env");
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const dev = process.env.NODE_ENV !== "production";

// O que a página pode carregar. Só do próprio site: um script injetado não
// consegue mandar dados para fora (connect-src) nem carregar código de outro
// domínio. Next ainda precisa de script inline; com nonce isso fecha mais.
// O player das aulas é o do YouTube (versão sem cookies); o site também aceita
// vídeos do Vimeo (Personalização do Site). Só esses dois entram em frame-src, mais
// o próprio site (a prévia do editor; quem pode ser emoldurado é decidido por frame-ancestors).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "frame-src 'self' https://www.youtube-nocookie.com https://player.vimeo.com",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws: wss:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  poweredByHeader: false,
  experimental: {
    // Importação de questões em JSON manda o arquivo (até 5 MB) numa Server Action.
    serverActions: { bodySizeLimit: "6mb" },
  },
  // As aulas passaram para dentro do curso: links antigos continuam funcionando.
  async redirects() {
    return [
      { source: "/aulas", destination: "/cursos", permanent: true },
      { source: "/aulas/:curso/:aula", destination: "/cursos/:curso/aulas/:aula", permanent: true },
      { source: "/aulas/:curso", destination: "/cursos/:curso", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Ninguém embute o site num iframe (evita clickjacking na tela de login).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: csp },
          // Só HTTPS por 2 anos (em produção; localhost é http).
          ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
        ],
      },
      {
        // Prévia do editor do site: abre DENTRO do próprio painel (mesma origem).
        // Sobrescreve só a proteção de iframe; fora do próprio site continua bloqueada.
        source: "/admin/site/previa",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
        ],
      },
    ];
  },
  // Pacotes internos do monorepo são TypeScript puro: o Next compila.
  transpilePackages: ["@app/db", "@app/validators"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
