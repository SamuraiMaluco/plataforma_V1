// Roda uma vez quando o servidor sobe. Em produção, variável crítica faltando
// para o servidor na hora, com a lista do que falta (só os nomes, nunca valores),
// em vez de o site subir e falhar depois, ou cair num valor fraco em silêncio.
export function register() {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") return;
  const faltando: string[] = [];
  const exigir = (nome: string, minimo = 1) => {
    if ((process.env[nome] ?? "").length < minimo)
      faltando.push(minimo > 1 ? `${nome} (mínimo ${minimo} caracteres)` : nome);
  };
  exigir("DATABASE_URL");
  exigir("BETTER_AUTH_SECRET", 32);
  exigir("BETTER_AUTH_URL");
  exigir("SECURITY_HASH_SECRET", 32);
  exigir("RESEND_API_KEY");
  exigir("EMAIL_FROM");
  if (process.env.BETTER_AUTH_URL && !process.env.BETTER_AUTH_URL.startsWith("https://")) {
    faltando.push("BETTER_AUTH_URL precisa começar com https:// em produção");
  }
  if (process.env.SECURITY_HASH_SECRET && process.env.SECURITY_HASH_SECRET === process.env.BETTER_AUTH_SECRET) {
    faltando.push("SECURITY_HASH_SECRET precisa ser diferente de BETTER_AUTH_SECRET");
  }
  // Google: as duas variáveis ou nenhuma (sem elas, o botão do Google não aparece).
  if (Boolean(process.env.GOOGLE_CLIENT_ID) !== Boolean(process.env.GOOGLE_CLIENT_SECRET)) {
    faltando.push("GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET vão juntas (as duas ou nenhuma)");
  }
  // Mercado Pago: token e chave secreta das notificações vão juntos (sem a
  // chave, ninguém confere a origem das notificações de pagamento).
  if (Boolean(process.env.MP_ACCESS_TOKEN) !== Boolean(process.env.MP_WEBHOOK_SECRET)) {
    faltando.push("MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET vão juntas (as duas ou nenhuma)");
  }
  if (process.env.MP_ACCESS_TOKEN?.startsWith("TEST-")) {
    faltando.push("MP_ACCESS_TOKEN de teste (TEST-...) em produção: use a credencial de produção");
  }
  if (faltando.length > 0) {
    throw new Error(`Configuração de produção incompleta:\n  - ${faltando.join("\n  - ")}`);
  }
}
