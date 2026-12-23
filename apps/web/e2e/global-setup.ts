import { readdirSync } from "node:fs";
import path from "node:path";
import { Client } from "pg";
import { BANCO_E2E } from "../playwright.config";
import { iniciarMercadoPagoSimulado } from "./mercadopago-simulado";

// Antes dos testes: confere o banco de teste (BANCO_E2E já foi conferido em playwright.config.ts), exige as migrações aplicadas e começa
// do zero (TRUNCATE em tudo, menos o histórico de migrações). Depois sobe o
// Mercado Pago simulado; no fim, derruba.
export default async function globalSetup() {
  const cliente = new Client({ connectionString: BANCO_E2E });
  await cliente.connect();
  try {
    const { rows: banco } = await cliente.query<{ nome: string }>("SELECT current_database() AS nome");
    if (!/test/i.test(banco[0]?.nome ?? "")) throw new Error("Banco conectado não é de teste: nada foi apagado.");
    const pasta = path.join(__dirname, "..", "..", "..", "packages", "db", "prisma", "migrations");
    const esperadas = readdirSync(pasta, { withFileTypes: true }).filter((d) => d.isDirectory()).length;
    const { rows: aplicadas } = await cliente
      .query<{ n: number }>("SELECT count(*)::int AS n FROM _prisma_migrations WHERE finished_at IS NOT NULL")
      .catch(() => ({ rows: [{ n: 0 }] }));
    if ((aplicadas[0]?.n ?? 0) < esperadas) {
      throw new Error(`Banco de teste sem as migrações (${aplicadas[0]?.n ?? 0} de ${esperadas}). Rode: pnpm db:teste`);
    }
    const { rows: tabelas } = await cliente.query<{ nome: string }>(
      "SELECT quote_ident(tablename) AS nome FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'",
    );
    if (tabelas.length)
      await cliente.query(`TRUNCATE ${tabelas.map((t) => t.nome).join(", ")} RESTART IDENTITY CASCADE`);
  } finally {
    await cliente.end();
  }
  const servidor = await iniciarMercadoPagoSimulado();
  return () => new Promise<void>((ok) => servidor.close(() => ok()));
}
