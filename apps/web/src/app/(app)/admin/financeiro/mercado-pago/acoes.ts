"use server";

import { assinarValor, gerarToken, parPkce } from "@app/db";
import { cookies, headers } from "next/headers";
import { hashSenhaDaConta, senhaConfere } from "@/lib/conta";
import { COOKIE_SEGURO } from "@/lib/cookies-sessao";
import {
  ambientePagamento,
  COOKIE_OAUTH_MP,
  conexaoDisponivel,
  desconectarMercadoPago,
  FINALIDADE_OAUTH_MP,
  urlDeAutorizacao,
} from "@/lib/mercadopago-conexao";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";
import { exigirAdminNaAcao, idDaSessaoAtual } from "@/lib/sessao";

const VALIDADE_MS = 10 * 60 * 1000;

export type RespostaConexao =
  | { ok: true; url?: string; mensagem?: string }
  | { ok: false; mensagem: string; erros?: Record<string, string> };

/**
 * Mexer na conta que recebe o dinheiro é sensível: o admin confirma a senha de
 * novo (reautenticação), com limite de tentativas. Devolve o erro para a tela ou null.
 */
async function conferirSenhaDoAdmin(adminId: string, senhaAtual: unknown): Promise<RespostaConexao | null> {
  const limite = await verificarLimite("CONECTAR_PAGAMENTO", { cabecalhos: await headers(), usuarioId: adminId });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  const senha = typeof senhaAtual === "string" ? senhaAtual : "";
  if (!senha || senha.length > 128)
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "Informe sua senha." } };
  const hash = await hashSenhaDaConta(adminId);
  if (!hash)
    return { ok: false, mensagem: "Sua conta entra só pelo Google: crie uma senha antes (Esqueci minha senha)." };
  if (!(await senhaConfere(hash, senha))) {
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "Senha incorreta." } };
  }
  return null;
}

/**
 * Primeiro passo do "Conectar Mercado Pago": confere a senha do admin, guarda
 * num cookie assinado o estado e o verificador PKCE (presos a esta sessão,
 * 10 minutos) e devolve o endereço da página de autorização do Mercado Pago.
 */
export async function iniciarConexao(dados: { senhaAtual: string; teste: boolean }): Promise<RespostaConexao> {
  const admin = await exigirAdminNaAcao();
  if (!conexaoDisponivel)
    return { ok: false, mensagem: "A aplicação do Mercado Pago ainda não está configurada no servidor." };
  if (dados.teste === true && ambientePagamento() === "producao") {
    return { ok: false, mensagem: "Conta de teste não pode receber neste servidor (ambiente de produção)." };
  }
  const recusa = await conferirSenhaDoAdmin(admin.id, dados.senhaAtual);
  if (recusa) return recusa;
  const sessaoId = await idDaSessaoAtual();
  if (!sessaoId) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };

  const estado = gerarToken();
  const { verificador, desafio } = parPkce();
  const conteudo = Buffer.from(
    JSON.stringify({
      e: estado,
      v: verificador,
      u: admin.id,
      s: sessaoId,
      t: dados.teste === true,
      x: Date.now() + VALIDADE_MS,
    }),
  ).toString("base64url");
  (await cookies()).set(COOKIE_OAUTH_MP, assinarValor(conteudo, FINALIDADE_OAUTH_MP), {
    httpOnly: true,
    secure: COOKIE_SEGURO,
    // Lax: o cookie volta na navegação vinda da página do Mercado Pago.
    sameSite: "lax",
    path: "/api/admin/mercadopago",
    maxAge: VALIDADE_MS / 1000,
  });
  return { ok: true, url: urlDeAutorizacao(estado, desafio) };
}

/**
 * Desconecta a conta ativa (com a senha do admin). Ela fica no histórico: os
 * pagamentos que já recebeu continuam sendo conferidos e acompanhados.
 */
export async function desconectarConta(dados: { senhaAtual: string }): Promise<RespostaConexao> {
  const admin = await exigirAdminNaAcao();
  const recusa = await conferirSenhaDoAdmin(admin.id, dados?.senhaAtual);
  if (recusa) return recusa;
  const conta = await desconectarMercadoPago(admin.id);
  if (conta) {
    await registrarEvento("PAGAMENTO_DESCONECTADO", {
      cabecalhos: await headers(),
      usuarioId: admin.id,
      detalhe: `mercadopago:${conta}`,
    });
  }
  return {
    ok: true,
    mensagem: conta
      ? "Conta desconectada. Os pagamentos que ela já recebeu continuam sendo conferidos."
      : "Não havia conta conectada.",
  };
}
