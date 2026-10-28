"use server";

import { cancelarPedido, criarPedido, prisma } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { exigirUsuarioNaAcao } from "@/lib/sessao";

export type RespostaPedido = { ok: true; liberado: boolean; numero: number } | { ok: false; mensagem: string };

async function aluno(): Promise<string | null> {
  try {
    return (await exigirUsuarioNaAcao()).id;
  } catch {
    return null;
  }
}

/**
 * O aluno pede um curso. Grátis: libera na hora. Pago: fica aguardando a
 * confirmação do pagamento (hoje o admin; fase 4, o PagBank). O preço vem do
 * banco, nunca da tela.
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
