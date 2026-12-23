import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig } from "vitest/config";
import { conferirBancoDeTeste } from "./src/banco-teste";

// Usa o .env da raiz quando existe (no seu computador). Na CI as variáveis vêm do job.
const env = path.resolve(import.meta.dirname, "../../.env");
if (existsSync(env)) process.loadEnvFile(env);

// Os testes NUNCA usam a DATABASE_URL do dia a dia (que pode ser o banco de
// desenvolvimento ou o de produção): só DATABASE_URL_TESTE, conferida em
// src/banco-teste.ts. Sem ela, os testes que precisam de banco são pulados
// (e o motivo aparece aqui), como no job de lint da CI.
const banco = conferirBancoDeTeste();
if (banco.ok) {
  process.env.DATABASE_URL = banco.url;
} else {
  delete process.env.DATABASE_URL;
  console.warn(`[testes] Testes de banco PULADOS: ${banco.motivo} Veja docs/testes.md.`);
}
// Prisma de migração (DIRECT_URL) também não pode apontar para o banco de verdade.
delete process.env.DIRECT_URL;

export default defineConfig({
  test: {
    // Os testes mexem no mesmo banco: um arquivo por vez.
    fileParallelism: false,
  },
});
