import { lerConfigEmail, resumoDaConfiguracao } from "@app/validators";

// Roda uma vez quando o servidor sobe. Em produção, variável crítica faltando
// para o servidor na hora, com a lista do que falta (só os nomes, nunca valores),
// em vez de o site subir e falhar depois, ou cair num valor fraco em silêncio.
export function register() {
  if (process.env.NODE_ENV !== "production" || process.env.NEXT_PHASE === "phase-production-build") return;
  // Primeira linha do log: commit no ar e o que chegou de configuração (sem valores).
  console.warn(JSON.stringify(resumoDaConfiguracao(process.env)));
  const faltando: string[] = [];
  const exigir = (nome: string, minimo = 1) => {
    if ((process.env[nome] ?? "").length < minimo)
      faltando.push(minimo > 1 ? `${nome} (mínimo ${minimo} caracteres)` : nome);
  };
  exigir("DATABASE_URL");
  exigir("BETTER_AUTH_SECRET", 32);
  exigir("BETTER_AUTH_URL");
  exigir("SECURITY_HASH_SECRET", 32);
  // E-mail: EMAIL_ENABLED=false dispensa o Resend (cadastro, senha e convites avisam
  // que o envio está indisponível). Ligado (ou sem a variável), as credenciais são obrigatórias.
  const email = lerConfigEmail(process.env);
  faltando.push(...email.problemas);
  if (!email.habilitado) {
    console.warn(JSON.stringify({ aviso: "EMAIL_ENABLED=false: nenhum e-mail sai; as telas avisam os usuários." }));
  }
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
  // Mercado Pago: a aplicação (botão "Conectar") precisa das duas chaves; e,
  // com pagamento on-line de qualquer jeito, a chave secreta dos avisos
  // (sem ela, ninguém confere a origem das notificações de pagamento).
  if (Boolean(process.env.MP_CLIENT_ID) !== Boolean(process.env.MP_CLIENT_SECRET)) {
    faltando.push("MP_CLIENT_ID e MP_CLIENT_SECRET vão juntas (as duas ou nenhuma)");
  }
  if ((process.env.MP_CLIENT_ID || process.env.MP_ACCESS_TOKEN) && !process.env.MP_WEBHOOK_SECRET) {
    faltando.push("MP_WEBHOOK_SECRET (chave secreta dos avisos do Mercado Pago)");
  }
  // Pagamento on-line sem a conferência de hora em hora: pedido pago cuja
  // notificação se perdeu ficaria pendente para sempre.
  if ((process.env.MP_CLIENT_ID || process.env.MP_ACCESS_TOKEN) && (process.env.TAREFAS_SEGREDO ?? "").length < 32) {
    faltando.push("TAREFAS_SEGREDO (32+ caracteres; usado pelo agendador que confere os pagamentos)");
  }
  if (process.env.MP_ACCESS_TOKEN?.startsWith("TEST-")) {
    faltando.push("MP_ACCESS_TOKEN de teste (TEST-...) em produção: use a credencial de produção");
  }
  if (faltando.length > 0) {
    throw new Error(`Configuração de produção incompleta:\n  - ${faltando.join("\n  - ")}`);
  }
}
