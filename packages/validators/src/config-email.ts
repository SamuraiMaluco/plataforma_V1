// Envio de e-mails ligado ou não (EMAIL_ENABLED), lido do ambiente.
// Só "false" desliga: vazia ou "true" exige as credenciais do Resend (o padrão
// seguro é cobrar a configuração, nunca desligar o envio por esquecimento).

export type ConfigEmail = {
  habilitado: boolean;
  /** Nomes do que falta ou está errado (nunca valores), para a conferência de produção. */
  problemas: string[];
};

type Ambiente = Record<string, string | undefined>;

export function lerConfigEmail(ambiente: Ambiente): ConfigEmail {
  const bruto = valorDeEmailEnabled(ambiente);
  const problemas: string[] = [];
  if (bruto !== "" && bruto !== "true" && bruto !== "false") {
    problemas.push('EMAIL_ENABLED precisa ser "true" ou "false"');
  }
  const habilitado = bruto !== "false";
  if (habilitado) {
    if (!ambiente.RESEND_API_KEY) problemas.push("RESEND_API_KEY");
    if (!ambiente.EMAIL_FROM) problemas.push("EMAIL_FROM");
    // Sem a variável, o log diz o caminho para subir sem Resend (e prova que este código está no ar).
    if (bruto === "" && problemas.length > 0) problemas.push("ou EMAIL_ENABLED=false para subir sem envio de e-mails");
  }
  return { habilitado, problemas };
}

/** Mensagem única para as telas e ações que dependem de e-mail. */
export const MENSAGEM_EMAIL_INDISPONIVEL = "O envio de e-mails está temporariamente indisponível.";

/** EMAIL_ENABLED normalizado: sem espaços, minúsculo e sem aspas coladas pelo painel ("false" → false). */
function valorDeEmailEnabled(ambiente: Ambiente): string {
  return (ambiente.EMAIL_ENABLED ?? "")
    .trim()
    .replace(/^(["'])(.*)\1$/, "$2")
    .trim()
    .toLowerCase();
}

const VARIAVEIS_DO_RESUMO = [
  "DATABASE_URL",
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "SECURITY_HASH_SECRET",
  "RESEND_API_KEY",
  "EMAIL_FROM",
] as const;

/**
 * Linha de diagnóstico da subida: qual commit está no ar e o que o servidor
 * recebeu. Só "definida"/"ausente" (nunca valores); de EMAIL_ENABLED, só o
 * estado interpretado. Responde "o deploy pegou o código e as variáveis novas?".
 */
export function resumoDaConfiguracao(ambiente: Ambiente) {
  const commit = (ambiente.RAILWAY_GIT_COMMIT_SHA ?? "").slice(0, 7) || "desconhecido";
  const bruto = valorDeEmailEnabled(ambiente);
  const emailEnabled =
    bruto === "" ? "ausente (vale true)" : bruto === "true" || bruto === "false" ? bruto : "inválido";
  const variaveis = Object.fromEntries(
    VARIAVEIS_DO_RESUMO.map((nome) => [nome, ambiente[nome] ? "definida" : "ausente"]),
  );
  return { configuracao: "subida", commit, EMAIL_ENABLED: emailEnabled, ...variaveis };
}
