import path from "node:path";
import { config as carregarEnv } from "dotenv";
import { defineConfig } from "prisma/config";

// O .env fica na raiz do monorepo, não dentro de packages/db.
carregarEnv({ path: path.resolve(import.meta.dirname, "../../.env"), quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Migrações usam a conexão DIRETA. No Neon, a conexão "pooled" (a do app)
    // passa por um pooler que atrapalha migrações. Sem DIRECT_URL, usa DATABASE_URL.
    // `generate` não precisa de banco, por isso não usamos env(): ele quebraria
    // o `generate` na CI sem as variáveis.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
