import "server-only";
import { prisma } from "@app/db";
import { z } from "zod";
import { buscarPagamentosDoPedido, mercadoPagoAtivo, processarPagamento } from "./mercadopago";

// Reconciliação dos pedidos avulsos com o Mercado Pago, sem depender da
// notificação: se ela não chegou (ou falhou) e o aluno não voltou à página do
// pedido, é aqui que o pagamento é encontrado. Roda de hora em hora (rota
// /api/tarefas/reconciliar, chamada pelo agendador) e pelo botão do admin.
//
// Seguro de repetir: quem libera é o mesmo processarPagamento das
// notificações (consulta a API, confere valor e referência; confirmar e
// estornar são idempotentes). Nada aqui confia em dado vindo do navegador.

const DIA = 24 * 60 * 60 * 1000;
/** Pendentes até esta idade são procurados (boleto pode levar dias para compensar). */
const JANELA_PENDENTES_MS = 10 * DIA;
/** Pagos até esta idade são conferidos de novo (estorno e contestação chegam depois). */
const JANELA_PAGOS_MS = 45 * DIA;

export type ResumoReconciliacao = {
  ativo: boolean;
  pendentesConferidos: number;
  liberados: number;
  pagosConferidos: number;
  estornados: number;
  /** Pedidos que não puderam ser conferidos agora (rede, API fora): ficam para a próxima rodada. */
  falhas: number;
};

export async function reconciliarPedidos(opcoes: { limite?: number; agora?: Date } = {}): Promise<ResumoReconciliacao> {
  const resumo: ResumoReconciliacao = {
    ativo: await mercadoPagoAtivo(),
    pendentesConferidos: 0,
    liberados: 0,
    pagosConferidos: 0,
    estornados: 0,
    falhas: 0,
  };
  if (!resumo.ativo) return resumo;
  const agora = opcoes.agora ?? new Date();
  const limite = z
    .number()
    .int()
    .min(1)
    .max(500)
    .catch(200)
    .parse(opcoes.limite ?? 200);

  const pendentes = await prisma.pedido.findMany({
    where: {
      status: "PENDENTE",
      valorCentavos: { gt: 0 },
      // Só quem chegou a abrir o checkout pode ter pago.
      mpPreferenciaId: { not: null },
      criadoEm: { gte: new Date(agora.getTime() - JANELA_PENDENTES_MS) },
    },
    orderBy: { criadoEm: "desc" },
    take: limite,
    select: { id: true },
  });
  for (const p of pendentes) {
    resumo.pendentesConferidos += 1;
    try {
      for (const pagamentoId of await buscarPagamentosDoPedido(p.id)) {
        const r = await processarPagamento(pagamentoId, p.id);
        if (r.startsWith("confirmar:liberado")) {
          resumo.liberados += 1;
          break;
        }
      }
    } catch (erro) {
      resumo.falhas += 1;
      console.error(
        JSON.stringify({ reconciliacao: "falha_pendente", motivo: erro instanceof Error ? erro.message : "?" }),
      );
    }
  }

  const pagos = await prisma.pedido.findMany({
    where: {
      status: "PAGO",
      mpPagamentoId: { not: null },
      pagoEm: { gte: new Date(agora.getTime() - JANELA_PAGOS_MS) },
    },
    orderBy: { pagoEm: "desc" },
    take: limite,
    select: { id: true, mpPagamentoId: true },
  });
  for (const p of pagos) {
    resumo.pagosConferidos += 1;
    try {
      const r = await processarPagamento(p.mpPagamentoId as string, p.id);
      if (r.startsWith("estorno:")) resumo.estornados += 1;
    } catch (erro) {
      resumo.falhas += 1;
      console.error(
        JSON.stringify({ reconciliacao: "falha_pago", motivo: erro instanceof Error ? erro.message : "?" }),
      );
    }
  }
  console.info(JSON.stringify({ reconciliacao: "fim", ...resumo }));
  return resumo;
}
