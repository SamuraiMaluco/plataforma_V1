// Prepara o banco dos testes: aplica as migrações em DATABASE_URL_TESTE.
//
//   pnpm db:teste
//
// Recusa qualquer banco que não pareça de teste (ver src/banco-teste.ts). O banco
// precisa existir (crie vazio no pgAdmin, ex.: plataforma_teste).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { conferirBancoDeTeste } from "../src/banco-teste";

const env = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(env)) process.loadEnvFile(env);

const banco = conferirBancoDeTeste();
if (!banco.ok) {
  console.error(`Banco de teste recusado: ${banco.motivo}`);
  process.exit(1);
}
console.info(`Aplicando migrações no banco de teste "${banco.nome}"...`);
const r = spawnSync("prisma", ["migrate", "deploy"], {
  stdio: "inherit",
  shell: process.platform === "win32",
  // DIRECT_URL também: a migração usa ela antes da DATABASE_URL.
  env: { ...process.env, DATABASE_URL: banco.url, DIRECT_URL: banco.url },
});
process.exit(r.status ?? 1);
