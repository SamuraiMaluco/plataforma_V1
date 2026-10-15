import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// O .env fica na raiz do monorepo (um só para o banco e para o app).
// Na Vercel não existe arquivo: as variáveis vêm do painel do projeto.
const envDaRaiz = path.resolve(import.meta.dirname, "../../.env");
if (existsSync(envDaRaiz)) process.loadEnvFile(envDaRaiz);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  poweredByHeader: false,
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
