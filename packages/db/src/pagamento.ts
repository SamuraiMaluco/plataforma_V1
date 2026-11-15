import { createHmac, timingSafeEqual } from "node:crypto";
import type { PrismaClient } from "./generated/prisma/client";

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
};

export type Decisao = { acao: "confirmar" } | { acao: "estornar" } | { acao: "ignorar"; motivo: string };

/**
 * O que fazer com o pedido diante do pagamento consultado. Confirmar só se o
 * pagamento está aprovado, em reais, para este pedido e com o valor exato do
 * pedido (um pagamento de R$ 1 com a referência de um curso de R$ 300 não libera).
 */
export function decidirPagamento(
  pagamento: PagamentoMercadoPago,
  pedido: { id: string; valorCentavos: number },
): Decisao {
  if (pagamento.external_reference !== pedido.id) return { acao: "ignorar", motivo: "referencia" };
  if (pagamento.status === "refunded" || pagamento.status === "charged_back") return { acao: "estornar" };
  if (pagamento.status !== "approved") return { acao: "ignorar", motivo: `status:${pagamento.status}` };
  if (pagamento.currency_id !== "BRL") return { acao: "ignorar", motivo: "moeda" };
  if (Math.round(pagamento.transaction_amount * 100) !== pedido.valorCentavos) {
    return { acao: "ignorar", motivo: "valor" };
  }
  return { acao: "confirmar" };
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
