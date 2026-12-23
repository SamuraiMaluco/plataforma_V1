"use server";

import { cancelarPedido, concederCurso, confirmarPedido, prisma, resolverOcorrencia } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { lerFormulario, type Resultado } from "@/lib/acao";
import { mercadoPagoAtivo } from "@/lib/mercadopago";
import { reconciliarPedidos } from "@/lib/reconciliacao";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Pedidos e liberação de cursos. Sem o Mercado Pago configurado, quem confirma
// o pagamento é o admin; com ele, só a confirmação do Mercado Pago. A regra em
// si (idempotente) está em @app/db.

const idSchema = z.uuid();

export async function confirmarPagamento(id: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Pedido inválido." };
  // Com o Mercado Pago ligado, quem confirma é ele (regra inegociável 1).
  if (await mercadoPagoAtivo()) {
    return {
      ok: false,
      mensagem: "Com o Mercado Pago ligado, a confirmação é automática. Pagamento por fora: use Liberar curso.",
    };
  }
  try {
    const r = await confirmarPedido(prisma, id, `admin:${admin.id}`);
    refresh();
    if (r === "nao-encontrado") return { ok: false, mensagem: "Pedido não encontrado." };
    return {
      ok: true,
      mensagem: r === "liberado" ? "Pagamento confirmado: curso liberado." : "Este pedido já estava pago.",
    };
  } catch (erro) {
    console.error("[pedidos] erro ao confirmar", erro);
    return { ok: false, mensagem: "Não foi possível confirmar. Tente de novo." };
  }
}

export async function cancelarPedidoAdmin(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Pedido inválido." };
  const ok = await cancelarPedido(prisma, id);
  refresh();
  return ok
    ? { ok: true, mensagem: "Pedido cancelado." }
    : { ok: false, mensagem: "Só pedido aguardando pagamento pode ser cancelado." };
}

const concederSchema = z.object({
  email: z.email("E-mail inválido.").trim().toLowerCase(),
  concursoId: z.uuid("Escolha o curso."),
});

/** Dá um curso direto a um aluno (cortesia, aluno antigo, pagamento por fora). */
export async function concederPorEmail(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = concederSchema.safeParse(valores);
  if (!v.success) {
    const erros = Object.fromEntries(v.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { ok: false, erros, valores };
  }
  const aluno = await prisma.user.findUnique({ where: { email: v.data.email }, select: { id: true, name: true } });
  if (!aluno) return { ok: false, erros: { email: "Nenhuma conta com este e-mail." }, valores };
  try {
    const r = await concederCurso(prisma, aluno.id, v.data.concursoId, admin.id);
    if (r === "curso-nao-encontrado") return { ok: false, erros: { concursoId: "Curso não encontrado." }, valores };
    refresh();
    return { ok: true, mensagem: `Curso liberado para ${aluno.name}.` };
  } catch (erro) {
    console.error("[pedidos] erro ao conceder", erro);
    return { ok: false, mensagem: "Não foi possível liberar. Tente de novo.", valores };
  }
}

/** Botão "Conferir com o Mercado Pago": a mesma reconciliação do agendador, na hora. */
export async function conferirPedidosAgora(): Promise<Resultado> {
  await exigirAdminNaAcao();
  try {
    const r = await reconciliarPedidos({ limite: 100 });
    if (!r.ativo) return { ok: false, mensagem: "O Mercado Pago não está configurado." };
    if (r.emAndamento)
      return { ok: false, mensagem: "Uma conferência já está em andamento. Tente de novo em alguns minutos." };
    refresh();
    const partes = [
      `${r.pendentesConferidos} ${r.pendentesConferidos === 1 ? "pendente conferido" : "pendentes conferidos"}`,
      r.liberados ? `${r.liberados} ${r.liberados === 1 ? "liberado" : "liberados"}` : null,
      r.estornados ? `${r.estornados} ${r.estornados === 1 ? "estornado" : "estornados"}` : null,
      r.falhas ? `${r.falhas} não puderam ser conferidos agora (tentam de novo na próxima rodada)` : null,
      r.interrompida ? "o resto fica para a próxima rodada" : null,
    ].filter(Boolean);
    return { ok: r.falhas === 0, mensagem: `Conferência feita: ${partes.join(", ")}.` };
  } catch (erro) {
    console.error(JSON.stringify({ reconciliacao: "erro_botao", motivo: erro instanceof Error ? erro.message : "?" }));
    return { ok: false, mensagem: "Não foi possível falar com o Mercado Pago agora. Tente de novo em instantes." };
  }
}

/** O admin tratou a ocorrência (devolveu o pagamento, conferiu a conta...). */
export async function marcarOcorrenciaResolvida(id: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Ocorrência inválida." };
  const ok = await resolverOcorrencia(prisma, id, admin.id);
  refresh();
  return ok
    ? { ok: true, mensagem: "Ocorrência marcada como resolvida." }
    : { ok: false, mensagem: "Ela já estava resolvida." };
}
