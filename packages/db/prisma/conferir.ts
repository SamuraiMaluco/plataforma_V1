// Confere, antes de subir o site, se o banco tem todas as migrações do projeto.
// Banco atrasado dá erro só quando a tela usa a coluna nova (ex.: "The column
// (not available) does not exist"), o que confunde. Aqui o aviso vem antes.
//
//   pnpm --filter @app/db conferir    (o pnpm dev já roda isto)

import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

const env = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(env)) process.loadEnvFile(env);

const pasta = path.resolve(import.meta.dirname, "migrations");
const doProjeto = readdirSync(pasta, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

try {
  const { prisma } = await import("../src/index");
  const [tabela] = await prisma.$queryRaw<{ existe: boolean }[]>`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS existe`;
  if (!tabela?.existe) {
    console.warn(
      "\n[banco] Este banco não tem o histórico de migrações. Se as telas derem erro, rode: pnpm db:deploy\n",
    );
  } else {
    const aplicadas = new Set(
      (
        await prisma.$queryRaw<{ migration_name: string }[]>`
          SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      ).map((m) => m.migration_name),
    );
    const faltando = doProjeto.filter((m) => !aplicadas.has(m));
    if (faltando.length > 0) {
      console.error(
        `\n[banco] O banco está desatualizado: ${faltando.length} migração(ões) não aplicada(s):\n  ${faltando.join("\n  ")}\n\nRode:  pnpm atualizar   (ou só: pnpm db:deploy e pnpm db:generate)\n`,
      );
      process.exitCode = 1;
    }
  }
  await prisma.$disconnect();
} catch (erro) {
  console.error(`\n[banco] Não consegui conferir o banco: ${erro instanceof Error ? erro.message : erro}`);
  console.error("Confira se o PostgreSQL está ligado e se o DATABASE_URL do .env está certo.\n");
  process.exitCode = 1;
}
