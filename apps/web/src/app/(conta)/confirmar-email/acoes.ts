"use server";

import { confirmarTrocaDeEmail, prisma } from "@app/db";
import { headers } from "next/headers";
import { after } from "next/server";
import { apagarCookieSessao, avisarMudanca } from "@/lib/conta";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";

export type RespostaConfirmacao = { ok: true } | { ok: false; mensagem: string };

/** Confirma o e-mail novo (POST: abrir o link sozinho não muda nada). */
export async function confirmarEmailNovo(token: string): Promise<RespostaConfirmacao> {
  const cabecalhos = await headers();
  const limite = await verificarLimite("CONFIRMAR_EMAIL", { cabecalhos });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  if (typeof token !== "string" || token.length < 20 || token.length > 100) {
    return { ok: false, mensagem: "Este link expirou ou já foi usado. Peça a troca de novo em Minha conta." };
  }
  const r = await confirmarTrocaDeEmail(prisma, token);
  if (!r.ok) {
    return {
      ok: false,
      mensagem:
        r.falha === "em_uso"
          ? "Esse endereço passou a ser usado por outra conta. Peça a troca com outro e-mail."
          : "Este link expirou ou já foi usado. Peça a troca de novo em Minha conta.",
    };
  }
  await registrarEvento("EMAIL_ALTERADO", { cabecalhos, usuarioId: r.usuarioId });
  await registrarEvento("SESSAO_REVOGADA", { cabecalhos, usuarioId: r.usuarioId, detalhe: "troca_de_email" });
  // As sessões já saíram do banco; aqui some também o cookie deste navegador.
  await apagarCookieSessao();
  after(async () => {
    try {
      await avisarMudanca(
        r.emailAntigo,
        "O e-mail da sua conta mudou",
        "O e-mail de acesso da sua conta foi trocado e este endereço não entra mais nela.",
      );
    } catch (erro) {
      console.error("[conta] falha ao avisar a troca de e-mail", erro instanceof Error ? erro.message : "");
    }
  });
  return { ok: true };
}
