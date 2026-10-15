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
    // Migrações usam a conexão DIRETA. Se um dia houver um pooler na frente do
    // banco (PgBouncer etc.), ele atrapalha migrações: aí use DIRECT_URL.
    // Sem DIRECT_URL, usa DATABASE_URL.
    // `generate` não precisa de banco, por isso não usamos env(): ele quebraria
    // o `generate` na CI sem as variáveis.
    // `||` e não `??`: no .env, `DIRECT_URL=` vazio chega como "" (não undefined),
    // e com `??` a migração tentava conectar num endereço em branco.
    url: process.env.DIRECT_URL || process.env.DATABASE_URL || "",
  },
});
