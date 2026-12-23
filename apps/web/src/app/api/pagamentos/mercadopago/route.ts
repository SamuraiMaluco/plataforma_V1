import { assinaturaMercadoPagoValida, concluirNotificacao, prisma, registrarNotificacao } from "@app/db";
import type { NextRequest } from "next/server";
import { acompanhamentoAtivo, processarPagamento } from "@/lib/mercadopago";
import { verificarLimite } from "@/lib/seguranca";

// Notificações do Mercado Pago. Ordem: limite por IP -> assinatura (x-signature)
// -> notificação repetida? -> consulta o pagamento na API -> confirma/estorna.
// Responde rápido (o Mercado Pago espera até 22 s) e com 500 quando algo falha
// do nosso lado, para ele tentar de novo.

const PROVEDOR = "mercadopago";
const TAMANHO_MAXIMO = 16 * 1024;

const resposta = (status: number, texto = "") =>
  new Response(texto, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(requisicao: NextRequest) {
  // Sem conta nenhuma (nem do histórico), a rota não existe.
  if (!(await acompanhamentoAtivo())) return resposta(404);
  const limite = await verificarLimite("WEBHOOK_PAGAMENTO", { cabecalhos: requisicao.headers });
  if (!limite.ok) return resposta(429);

  const url = new URL(requisicao.url);
  const textoCorpo = await requisicao.text();
  if (textoCorpo.length > TAMANHO_MAXIMO) return resposta(413);
  let corpo: { id?: unknown; type?: unknown; action?: unknown; data?: { id?: unknown } } | null = null;
  try {
    corpo = textoCorpo ? JSON.parse(textoCorpo) : null;
  } catch {
    corpo = null;
  }

  const tipo = url.searchParams.get("type") ?? url.searchParams.get("topic") ?? String(corpo?.type ?? "");
  const dataId = url.searchParams.get("data.id") ?? url.searchParams.get("id");
  // Só pagamentos interessam (pedido comercial, plano etc. são ignorados).
  if (tipo !== "payment") return resposta(200);
  if (!dataId || !/^\d{1,24}$/.test(dataId)) return resposta(400);

  const segredo = process.env.MP_WEBHOOK_SECRET ?? "";
  const requestId = requisicao.headers.get("x-request-id");
  if (segredo) {
    const valida = assinaturaMercadoPagoValida({
      assinatura: requisicao.headers.get("x-signature"),
      requestId,
      dataId,
      segredo,
    });
    if (!valida) {
      console.warn(JSON.stringify({ mercadopago: "assinatura_invalida" }));
      return resposta(401);
    }
  } else if (process.env.NODE_ENV === "production") {
    // instrumentation.ts já impede subir assim; dupla garantia.
    return resposta(503);
  }

  const eventoId =
    typeof corpo?.id === "string" || typeof corpo?.id === "number"
      ? String(corpo.id).slice(0, 80)
      : `${dataId}:${requestId ?? "sem-request-id"}`.slice(0, 120);
  const acao = typeof corpo?.action === "string" ? corpo.action.slice(0, 40) : tipo;
  try {
    const registro = await registrarNotificacao(prisma, {
      provedor: PROVEDOR,
      eventoId,
      tipo: acao,
      recursoId: dataId,
    });
    if (registro === "repetida") return resposta(200);
    const resultado = await processarPagamento(dataId);
    await concluirNotificacao(prisma, PROVEDOR, eventoId, resultado);
    console.info(JSON.stringify({ mercadopago: "notificacao", resultado }));
    return resposta(200);
  } catch (erro) {
    console.error(
      JSON.stringify({ mercadopago: "notificacao_erro", motivo: erro instanceof Error ? erro.message : "?" }),
    );
    return resposta(500);
  }
}
