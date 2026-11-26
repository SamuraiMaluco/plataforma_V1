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
  const bruto = (ambiente.EMAIL_ENABLED ?? "").trim().toLowerCase();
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
