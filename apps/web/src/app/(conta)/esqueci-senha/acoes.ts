"use server";

import { criarTokenConta, hashToken, normalizarEmail, prisma, VALIDADE_REDEFINICAO_MS } from "@app/db";
import { esqueciSenhaSchema } from "@app/validators";
import { headers } from "next/headers";
import { after } from "next/server";
import { urlDoSite } from "@/lib/conta";
import { emailComBotao, emailHabilitado, enviarEmail } from "@/lib/email";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";

const MENSAGEM_SEM_RECUPERACAO =
  "A recuperação de senha está indisponível: o envio de e-mails está temporariamente desligado. Fale com a equipe da plataforma.";

export type RespostaPedido = { ok: true } | { ok: false; mensagem: string; erros?: Record<string, string> };

/**
 * Pedido de redefinição. A resposta é a mesma exista ou não a conta, e o
 * e-mail sai DEPOIS da resposta (after): o tempo de resposta também não
 * denuncia quem tem cadastro.
 */
export async function pedirRedefinicao(email: string): Promise<RespostaPedido> {
  // Envio desligado: recusa antes de procurar a conta (a resposta é igual para
  // todos e nenhum token fica criado à toa).
  if (!emailHabilitado()) return { ok: false, mensagem: MENSAGEM_SEM_RECUPERACAO };
  const v = esqueciSenhaSchema.safeParse({ email });
  if (!v.success) return { ok: false, mensagem: "Informe um e-mail válido.", erros: { email: "E-mail inválido." } };
  const cabecalhos = await headers();
  const limite = await verificarLimite("RESET_SENHA", { cabecalhos, email: v.data.email });
  if (!limite.ok) {
    await registrarEvento("RATE_LIMIT", { cabecalhos, email: v.data.email, detalhe: "RESET_SENHA" });
    return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  }

  const usuario = await prisma.user.findUnique({
    where: { email: normalizarEmail(v.data.email) },
    select: { id: true, email: true },
  });
  if (!usuario) {
    hashToken("equilibra-o-tempo-de-resposta");
    return { ok: true };
  }

  const token = await criarTokenConta(prisma, {
    usuarioId: usuario.id,
    tipo: "REDEFINIR_SENHA",
    validadeMs: VALIDADE_REDEFINICAO_MS,
  });
  await registrarEvento("RESET_SENHA_SOLICITADO", { cabecalhos, usuarioId: usuario.id });
  after(async () => {
    try {
      const { texto, html } = emailComBotao({
        titulo: "Redefinir sua senha",
        paragrafo:
          "Recebemos um pedido para trocar a senha da sua conta. O link vale por 30 minutos e funciona uma vez só.",
        botao: "Escolher nova senha",
        url: urlDoSite(`/redefinir-senha?token=${token}`),
      });
      await enviarEmail({
        para: usuario.email,
        assunto: "Redefinir sua senha",
        texto,
        html,
        idempotencia: `redefinir-${hashToken(token)}`,
      });
    } catch (erro) {
      console.error("[conta] falha ao enviar o e-mail de redefinição", erro instanceof Error ? erro.message : "");
    }
  });
  return { ok: true };
}
