import { createAuthClient } from "better-auth/react";

// Mesmo domínio do site, então não precisa de baseURL.
export const authClient = createAuthClient();

/** Traduz os códigos de erro do Better Auth para mensagens ao aluno. */
export function mensagemDeErro(erro: { code?: string; status?: number; message?: string } | null | undefined) {
  if (!erro) return "Algo deu errado. Tente de novo.";
  if (erro.status === 429) return "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";
  switch (erro.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-mail ou senha incorretos.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirme seu e-mail antes de entrar. Reenviamos o link para você.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Já existe uma conta com este e-mail. Tente entrar ou recuperar a senha.";
    case "PASSWORD_TOO_SHORT":
      return "A senha está curta demais.";
    case "PASSWORD_TOO_LONG":
      return "A senha está longa demais.";
    case "INVALID_PASSWORD":
      return "A senha atual está incorreta.";
    case "TERMOS_NAO_ACEITOS":
      return "Para criar a conta, aceite os Termos de uso.";
    case "INVALID_TOKEN":
      return "Este link expirou ou já foi usado. Peça um novo.";
    default:
      return "Algo deu errado. Tente de novo.";
  }
}
