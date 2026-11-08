import { randomUUID } from "node:crypto";
import type { PrismaClient, TipoTokenConta } from "./generated/prisma/client";
import { gerarToken, hashToken } from "./seguranca";

// Regras dos links enviados por e-mail (redefinir senha, confirmar e-mail novo)
// e das mudanças sensíveis da conta. Tudo que muda credencial derruba TODAS as
// sessões da pessoa, na mesma transação.

export const VALIDADE_REDEFINICAO_MS = 30 * 60 * 1000;
export const VALIDADE_TROCA_EMAIL_MS = 60 * 60 * 1000;

/**
 * Cria um link de uso único e devolve o token puro (que vai só no e-mail).
 * Os links anteriores do mesmo tipo, ainda não usados, deixam de valer.
 */
export async function criarTokenConta(
  cliente: PrismaClient,
  dados: { usuarioId: string; tipo: TipoTokenConta; validadeMs: number; novoEmail?: string },
): Promise<string> {
  const token = gerarToken();
  const agora = new Date();
  await cliente.$transaction([
    cliente.tokenConta.updateMany({
      where: { usuarioId: dados.usuarioId, tipo: dados.tipo, usadoEm: null },
      data: { usadoEm: agora },
    }),
    cliente.tokenConta.create({
      data: {
        usuarioId: dados.usuarioId,
        tipo: dados.tipo,
        hash: hashToken(token),
        novoEmail: dados.novoEmail ?? null,
        expiraEm: new Date(agora.getTime() + dados.validadeMs),
      },
    }),
  ]);
  // De vez em quando, limpa links vencidos há mais de um dia.
  if (Math.random() < 0.02) {
    await cliente.tokenConta.deleteMany({ where: { expiraEm: { lt: new Date(agora.getTime() - 86_400_000) } } });
  }
  return token;
}

export type FalhaToken = "invalido" | "expirado" | "usado";

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

/** Marca o link como usado (uma vez só, mesmo com dois cliques ao mesmo tempo). */
async function consumir(tx: Tx, token: string, tipo: TipoTokenConta, agora: Date) {
  const linha = await tx.tokenConta.findUnique({ where: { hash: hashToken(token) } });
  if (!linha || linha.tipo !== tipo) return { falha: "invalido" as const };
  if (linha.usadoEm) return { falha: "usado" as const };
  if (linha.expiraEm <= agora) return { falha: "expirado" as const };
  const { count } = await tx.tokenConta.updateMany({
    where: { id: linha.id, usadoEm: null },
    data: { usadoEm: agora },
  });
  if (count !== 1) return { falha: "usado" as const };
  // Outros links pendentes da mesma pessoa e tipo também morrem.
  await tx.tokenConta.updateMany({
    where: { usuarioId: linha.usuarioId, tipo, usadoEm: null },
    data: { usadoEm: agora },
  });
  return { linha };
}

/** Só confere se o link ainda vale (para a tela não oferecer formulário inútil). */
export async function conferirTokenConta(
  cliente: PrismaClient,
  token: string,
  tipo: TipoTokenConta,
): Promise<{ ok: true; novoEmail: string | null } | { ok: false; falha: FalhaToken }> {
  const linha = await cliente.tokenConta.findUnique({ where: { hash: hashToken(token) } });
  if (!linha || linha.tipo !== tipo) return { ok: false, falha: "invalido" };
  if (linha.usadoEm) return { ok: false, falha: "usado" };
  if (linha.expiraEm <= new Date()) return { ok: false, falha: "expirado" };
  return { ok: true, novoEmail: linha.novoEmail };
}

/**
 * Redefine a senha pelo link, numa transação: consome o link, invalida os
 * outros, grava a senha nova (cria o login com senha se a conta só tinha
 * Google), confirma o e-mail (o link chegou nele) e derruba todas as sessões.
 */
export async function redefinirSenhaComToken(
  cliente: PrismaClient,
  token: string,
  hashDaSenha: string,
): Promise<{ ok: true; usuarioId: string } | { ok: false; falha: FalhaToken }> {
  const agora = new Date();
  return cliente.$transaction(async (tx) => {
    const r = await consumir(tx, token, "REDEFINIR_SENHA", agora);
    if (!r.linha) return { ok: false, falha: r.falha };
    const usuarioId = r.linha.usuarioId;
    const { count } = await tx.account.updateMany({
      where: { userId: usuarioId, providerId: "credential" },
      data: { password: hashDaSenha },
    });
    if (count === 0) {
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: usuarioId,
          providerId: "credential",
          userId: usuarioId,
          password: hashDaSenha,
        },
      });
    }
    await tx.user.update({ where: { id: usuarioId }, data: { emailVerified: true } });
    await tx.session.deleteMany({ where: { userId: usuarioId } });
    return { ok: true, usuarioId };
  });
}

/** Troca a senha de quem está logado (a senha atual já foi conferida) e derruba todas as sessões. */
export async function trocarSenhaDaConta(cliente: PrismaClient, usuarioId: string, hashDaSenha: string) {
  await cliente.$transaction([
    cliente.account.updateMany({
      where: { userId: usuarioId, providerId: "credential" },
      data: { password: hashDaSenha },
    }),
    // Links de redefinição pendentes também morrem: a senha que eles trocariam já mudou.
    cliente.tokenConta.updateMany({
      where: { usuarioId, tipo: "REDEFINIR_SENHA", usadoEm: null },
      data: { usadoEm: new Date() },
    }),
    cliente.session.deleteMany({ where: { userId: usuarioId } }),
  ]);
}

/**
 * Efetiva a troca de e-mail pelo link enviado ao endereço novo: consome o link,
 * confere de novo que ninguém pegou o endereço nesse meio-tempo, troca e
 * derruba todas as sessões.
 */
export async function confirmarTrocaDeEmail(
  cliente: PrismaClient,
  token: string,
): Promise<
  { ok: true; usuarioId: string; emailAntigo: string; emailNovo: string } | { ok: false; falha: FalhaToken | "em_uso" }
> {
  const agora = new Date();
  return cliente.$transaction(async (tx) => {
    const r = await consumir(tx, token, "TROCAR_EMAIL", agora);
    if (!r.linha) return { ok: false, falha: r.falha };
    const novo = r.linha.novoEmail;
    if (!novo) return { ok: false, falha: "invalido" };
    const dono = await tx.user.findUnique({ where: { email: novo }, select: { id: true } });
    if (dono) return { ok: false, falha: "em_uso" };
    const antes = await tx.user.findUniqueOrThrow({ where: { id: r.linha.usuarioId }, select: { email: true } });
    await tx.user.update({ where: { id: r.linha.usuarioId }, data: { email: novo, emailVerified: true } });
    await tx.session.deleteMany({ where: { userId: r.linha.usuarioId } });
    return { ok: true, usuarioId: r.linha.usuarioId, emailAntigo: antes.email, emailNovo: novo };
  });
}
