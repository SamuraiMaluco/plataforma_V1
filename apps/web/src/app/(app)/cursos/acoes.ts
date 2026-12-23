"use server";

import { cancelarPedido, criarPedido, prisma } from "@app/db";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { abrirCheckout, mercadoPagoAtivo, processarPagamento } from "@/lib/mercadopago";
import { MENSAGEM_LIMITE_SEGURANCA, verificarLimite } from "@/lib/seguranca";
import { exigirUsuarioNaAcao } from "@/lib/sessao";

export type RespostaPedido =
  | { ok: true; liberado: boolean; numero: number; urlPagamento?: string; mensagem?: string }
  | { ok: false; mensagem: string };

async function aluno(): Promise<string | null> {
  try {
    return (await exigirUsuarioNaAcao()).id;
  } catch {
    return null;
  }
}

/**
 * O aluno pede um curso. Grátis: libera na hora. Pago: com o Mercado Pago
 * ligado, devolve o link do checkout; sem ele, fica aguardando o admin
 * confirmar. O preço vem do banco, nunca da tela.
 */
export async function pedirCurso(concursoId: string): Promise<RespostaPedido> {
  const usuarioId = await aluno();
  if (!usuarioId) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  if (!(await dentroDoLimite("pedirCurso", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!z.uuid().safeParse(concursoId).success) return { ok: false, mensagem: "Curso não encontrado." };
  try {
    const r = await criarPedido(prisma, usuarioId, concursoId);
    if (!r.ok) {
      return {
        ok: false,
        mensagem:
          r.motivo === "ja-tem-vitalicio"
            ? "Você já tem este curso, com acesso vitalício."
            : "Este curso não está à venda agora.",
      };
    }
    const pedido = await prisma.pedido.findUniqueOrThrow({ where: { id: r.pedidoId }, select: { numero: true } });
    if (!r.liberado && (await mercadoPagoAtivo())) {
      const checkout = await abrirCheckout(r.pedidoId, usuarioId);
      refresh();
      return checkout.ok
        ? { ok: true, liberado: false, numero: pedido.numero, urlPagamento: checkout.url }
        : { ok: true, liberado: false, numero: pedido.numero, mensagem: checkout.mensagem };
    }
    refresh();
    return { ok: true, liberado: r.liberado, numero: pedido.numero };
  } catch (erro) {
    console.error("[cursos] erro ao pedir curso", erro);
    return { ok: false, mensagem: "Não foi possível registrar o pedido. Tente de novo." };
  }
}

/** O aluno desiste de um pedido ainda não pago. Só o dele (outro aluno = não encontrado). */
export async function cancelarMeuPedido(pedidoId: string): Promise<{ ok: boolean; mensagem?: string }> {
  const usuarioId = await aluno();
  if (!usuarioId) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  if (!(await dentroDoLimite("pedirCurso", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!z.uuid().safeParse(pedidoId).success) return { ok: false, mensagem: "Pedido não encontrado." };
  const ok = await cancelarPedido(prisma, pedidoId, new Date(), usuarioId);
  refresh();
  return ok ? { ok: true } : { ok: false, mensagem: "Pedido não encontrado ou já confirmado." };
}

/** Link para pagar um pedido aberto do próprio aluno (Mercado Pago). */
export async function pagarPedido(
  pedidoId: string,
): Promise<{ ok: true; url: string } | { ok: false; mensagem: string }> {
  const usuarioId = await aluno();
  if (!usuarioId) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  if (!z.uuid().safeParse(pedidoId).success) return { ok: false, mensagem: "Pedido não encontrado." };
  const limite = await verificarLimite("PAGAMENTO", { cabecalhos: await headers(), usuarioId });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  return abrirCheckout(pedidoId, usuarioId);
}

/**
 * Na volta do Mercado Pago: confere o pagamento indicado na URL consultando a
 * API (a URL em si não vale nada), para liberar sem esperar a notificação.
 * Só para pedido do próprio aluno; a referência do pagamento tem que ser este pedido.
 */
export async function conferirPagamento(pedidoId: string, pagamentoId: string): Promise<{ status: string }> {
  const usuarioId = await aluno();
  if (!usuarioId) return { status: "sem-sessao" };
  if (!z.uuid().safeParse(pedidoId).success || !/^\d{1,24}$/.test(pagamentoId)) return { status: "invalido" };
  if (!(await mercadoPagoAtivo())) return { status: "desligado" };
  const limite = await verificarLimite("PAGAMENTO", { cabecalhos: await headers(), usuarioId });
  if (!limite.ok) return { status: "limite" };
  const pedido = await prisma.pedido.findFirst({
    where: { id: pedidoId, usuarioId },
    select: { status: true, mpContaId: true },
  });
  if (!pedido) return { status: "invalido" };
  if (pedido.status !== "PENDENTE") return { status: pedido.status };
  try {
    await processarPagamento(pagamentoId, { id: pedidoId, contaId: pedido.mpContaId });
  } catch (erro) {
    console.error("[cursos] erro ao conferir pagamento", erro instanceof Error ? erro.message : "");
  }
  const depois = await prisma.pedido.findFirst({ where: { id: pedidoId, usuarioId }, select: { status: true } });
  refresh();
  return { status: depois?.status ?? "invalido" };
}
