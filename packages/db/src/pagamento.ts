import { createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient, TipoOcorrenciaPagamento } from "./generated/prisma/client";

// Peças do pagamento que não dependem do Next: conferir a assinatura da
// notificação do Mercado Pago, decidir o que um pagamento significa para o
// pedido e registrar notificações (para não processar a mesma duas vezes).

/**
 * Confere o cabeçalho x-signature ("ts=...,v1=...") de uma notificação do
 * Mercado Pago: HMAC-SHA256 (hex), com a chave secreta do painel, de
 * "id:<data.id da URL>;request-id:<x-request-id>;ts:<ts>;". Partes ausentes
 * saem do texto, como manda a documentação.
 */
export function assinaturaMercadoPagoValida(dados: {
  assinatura: string | null;
  requestId: string | null;
  dataId: string | null;
  segredo: string;
}): boolean {
  if (!dados.assinatura || !dados.segredo) return false;
  const partes = Object.fromEntries(
    dados.assinatura.split(",").map((p) => {
      const [chave = "", ...resto] = p.split("=");
      return [chave.trim(), resto.join("=").trim()];
    }),
  );
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  let manifesto = "";
  // Id alfanumérico vai em minúsculas (exemplo da documentação para ids de pedido).
  if (dados.dataId) manifesto += `id:${/^[0-9]+$/.test(dados.dataId) ? dados.dataId : dados.dataId.toLowerCase()};`;
  if (dados.requestId) manifesto += `request-id:${dados.requestId};`;
  manifesto += `ts:${ts};`;
  const esperado = Buffer.from(createHmac("sha256", dados.segredo).update(manifesto).digest("hex"));
  const recebido = Buffer.from(v1.toLowerCase());
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

/** O que importa de um pagamento consultado na API do Mercado Pago. */
export type PagamentoMercadoPago = {
  id: string;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
  /** Conta que recebeu (user_id do vendedor). */
  collector_id: string | null;
  /** true = produção; false = pagamento de teste (sandbox). */
  live_mode: boolean | null;
};

/** Ambiente de pagamento do servidor: em "producao", pagamento de teste nunca libera. */
export type AmbientePagamento = "producao" | "teste";

export type Decisao = { acao: "confirmar" } | { acao: "estornar" } | { acao: "ignorar"; motivo: string };

/**
 * O que fazer com o pedido diante do pagamento consultado. Confirmar só se o
 * pagamento está aprovado, em reais, para este pedido, com o valor exato do
 * pedido (um pagamento de R$ 1 com a referência de um curso de R$ 300 não libera),
 * recebido pela conta do pedido e, em produção, feito em produção (live_mode).
 */
export function decidirPagamento(
  pagamento: PagamentoMercadoPago,
  pedido: { id: string; valorCentavos: number },
  contexto: { contaEsperada: string | null; ambiente: AmbientePagamento },
): Decisao {
  if (pagamento.external_reference !== pedido.id) return { acao: "ignorar", motivo: "referencia" };
  // Conta e ambiente vêm antes de tudo: um estorno de pagamento de outra conta
  // ou de teste também não pode mexer no pedido.
  if (!contexto.contaEsperada || pagamento.collector_id !== contexto.contaEsperada) {
    return { acao: "ignorar", motivo: "conta" };
  }
  if (contexto.ambiente === "producao" && pagamento.live_mode !== true) return { acao: "ignorar", motivo: "ambiente" };
  if (pagamento.status === "refunded" || pagamento.status === "charged_back") return { acao: "estornar" };
  if (pagamento.status !== "approved") return { acao: "ignorar", motivo: `status:${pagamento.status}` };
  if (pagamento.currency_id !== "BRL") return { acao: "ignorar", motivo: "moeda" };
  if (Math.round(pagamento.transaction_amount * 100) !== pedido.valorCentavos) {
    return { acao: "ignorar", motivo: "valor" };
  }
  return { acao: "confirmar" };
}

/**
 * Ocorrência financeira para o admin (pagamento que não bateu, pago duas vezes...).
 * A mesma (tipo + referência) não duplica; uma resolvida que volta a acontecer reabre.
 */
export async function registrarOcorrencia(
  cliente: PrismaClient,
  dados: { tipo: TipoOcorrenciaPagamento; referencia: string; pedidoId?: string | null; detalhe?: string },
): Promise<void> {
  const detalhe = dados.detalhe?.slice(0, 300) ?? null;
  await cliente.ocorrenciaPagamento.upsert({
    where: { tipo_referencia: { tipo: dados.tipo, referencia: dados.referencia } },
    create: { tipo: dados.tipo, referencia: dados.referencia, pedidoId: dados.pedidoId ?? null, detalhe },
    update: { detalhe, resolvidaEm: null, resolvidaPorId: null },
  });
}

export async function resolverOcorrencia(cliente: PrismaClient, id: string, adminId: string): Promise<boolean> {
  const r = await cliente.ocorrenciaPagamento.updateMany({
    where: { id, resolvidaEm: null },
    data: { resolvidaEm: new Date(), resolvidaPorId: adminId },
  });
  return r.count === 1;
}

/**
 * Trava de uma tarefa agendada (reconciliação): só uma execução por vez. A trava
 * vence sozinha (duracaoMs) se a execução morrer no meio. Devolve false se outra
 * execução está em andamento.
 */
export async function travarTarefa(cliente: PrismaClient, nome: string, duracaoMs: number, agora = new Date()) {
  await cliente.tarefa.createMany({ data: [{ nome }], skipDuplicates: true });
  const r = await cliente.tarefa.updateMany({
    where: { nome, OR: [{ travadaAte: null }, { travadaAte: { lt: agora } }] },
    data: { travadaAte: new Date(agora.getTime() + duracaoMs), ultimoInicioEm: agora },
  });
  return r.count === 1;
}

export async function liberarTarefa(cliente: PrismaClient, nome: string, resumo: string, falhou: boolean) {
  const agora = new Date();
  await cliente.tarefa.update({
    where: { nome },
    data: {
      travadaAte: null,
      ultimoFimEm: agora,
      ultimoResumo: resumo.slice(0, 500),
      ...(falhou ? { ultimaFalhaEm: agora } : {}),
    },
  });
}

/**
 * Registra a notificação. "repetida" = já tinha chegado e foi processada:
 * não faz de novo. Notificação que chegou mas falhou no meio (sem
 * processadoEm) é processada outra vez na repetição.
 */
export async function registrarNotificacao(
  cliente: PrismaClient,
  dados: { provedor: string; eventoId: string; tipo: string; recursoId: string },
): Promise<"nova" | "repetida"> {
  const existente = await cliente.eventoPagamento.findUnique({
    where: { provedor_eventoId: { provedor: dados.provedor, eventoId: dados.eventoId } },
    select: { processadoEm: true },
  });
  if (existente?.processadoEm) return "repetida";
  if (!existente) {
    try {
      await cliente.eventoPagamento.create({ data: dados });
    } catch {
      // Duas entregas ao mesmo tempo: a outra criou a linha. Segue normalmente;
      // confirmar e estornar são idempotentes.
    }
  }
  return "nova";
}

export async function concluirNotificacao(
  cliente: PrismaClient,
  provedor: string,
  eventoId: string,
  resultado: string,
): Promise<void> {
  await cliente.eventoPagamento.updateMany({
    where: { provedor, eventoId },
    data: { resultado: resultado.slice(0, 60), processadoEm: new Date() },
  });
}
