// Banco dos testes automatizados (Vitest do pacote db e Playwright do app).
//
// Os testes criam usuários, pedidos e matrículas e, no e2e, LIMPAM o banco no
// começo. Por isso nunca usam DATABASE_URL (que no seu .env pode ser o banco de
// desenvolvimento ou até o de produção): usam DATABASE_URL_TESTE, e só se ela
// apontar para um banco que pareça de teste. Sem arquivo nenhum de dependência:
// é importado pelas configurações do Vitest e do Playwright.

const HOSTS_LOCAIS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export type ResultadoBancoTeste = { ok: true; url: string; nome: string } | { ok: false; motivo: string };

/**
 * Confere DATABASE_URL_TESTE: precisa existir, ser Postgres, ter "teste" ou "test"
 * no nome do banco e (salvo PERMITIR_BANCO_TESTE_REMOTO=1) estar nesta máquina.
 * Também recusa se for igual a DATABASE_URL (mesmo banco do dia a dia).
 */
export function conferirBancoDeTeste(env: Record<string, string | undefined> = process.env): ResultadoBancoTeste {
  const bruto = env.DATABASE_URL_TESTE?.trim();
  if (!bruto) return { ok: false, motivo: "DATABASE_URL_TESTE não está definida." };
  let url: URL;
  try {
    url = new URL(bruto);
  } catch {
    return { ok: false, motivo: "DATABASE_URL_TESTE não é um endereço válido." };
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    return { ok: false, motivo: "DATABASE_URL_TESTE precisa ser postgresql://..." };
  }
  const nome = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/test/i.test(nome)) {
    return {
      ok: false,
      motivo: `O banco "${nome}" não parece de teste: use um nome com "teste" (ex.: plataforma_teste).`,
    };
  }
  if (!HOSTS_LOCAIS.has(url.hostname) && env.PERMITIR_BANCO_TESTE_REMOTO !== "1") {
    return {
      ok: false,
      motivo: `DATABASE_URL_TESTE aponta para outra máquina (${url.hostname}). Testes só rodam em banco local (ou defina PERMITIR_BANCO_TESTE_REMOTO=1 de propósito).`,
    };
  }
  if (env.DATABASE_URL && env.DATABASE_URL.trim() === bruto) {
    return { ok: false, motivo: "DATABASE_URL_TESTE é igual a DATABASE_URL: os testes precisam de um banco só deles." };
  }
  return { ok: true, url: bruto, nome };
}
