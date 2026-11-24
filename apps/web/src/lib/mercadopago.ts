import "server-only";
import { confirmarPedido, decidirPagamento, estornarPedido, type PagamentoMercadoPago, prisma } from "@app/db";
import { z } from "zod";
import { NOME_APP } from "./marca";
import { tokenMercadoPago } from "./mercadopago-conexao";

// Mercado Pago (Checkout Pro). O aluno paga na página do Mercado Pago; quem
// libera o curso é a notificação (webhook) com assinatura conferida, e mesmo
// assim o pedido só é confirmado depois de consultar o pagamento na API do
// Mercado Pago com o nosso token: nada que chega de fora é aceito como verdade.
// O token vem da conta conectada em Administração (lib/mercadopago-conexao.ts)
// ou, sem ela, de MP_ACCESS_TOKEN. Sem nenhum dos dois, a venda paga volta ao
// modo manual (admin confirma).

const API = (process.env.MP_API_URL || "https://api.mercadopago.com").replace(/\/$/, "");

/** Há uma conta do Mercado Pago para receber (o pagamento on-line está ligado). */
export async function mercadoPagoAtivo(): Promise<boolean> {
  return Boolean(await tokenMercadoPago());
}

/** O link do checkout vale 24 h; reaproveitado enquanto faltar mais de 10 min. */
const VALIDADE_CHECKOUT_MS = 24 * 60 * 60 * 1000;
const FOLGA_MS = 10 * 60 * 1000;

function urlDoSite(caminho: string) {
  return new URL(caminho, process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString();
}

async function chamar(caminho: string, init: RequestInit & { idempotencia?: string } = {}) {
  const { idempotencia, ...resto } = init;
  const token = await tokenMercadoPago();
  if (!token) throw new Error("Mercado Pago sem conta conectada");
  return fetch(`${API}${caminho}`, {
    ...resto,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(idempotencia ? { "X-Idempotency-Key": idempotencia } : {}),
    },
  });
}

const respostaPreferencia = z.object({
  id: z.string(),
  init_point: z.url(),
});

export type Checkout = { ok: true; url: string } | { ok: false; mensagem: string };

/**
 * Link de pagamento do pedido (cria a preferência no Mercado Pago ou reaproveita
 * a que ainda vale). Preço, curso e e-mail vêm do banco, nunca da tela.
 */
export async function abrirCheckout(pedidoId: string, usuarioId: string): Promise<Checkout> {
  if (!(await mercadoPagoAtivo())) return { ok: false, mensagem: "O pagamento on-line ainda não está disponível." };
  const pedido = await prisma.pedido.findFirst({
    where: { id: pedidoId, usuarioId },
    select: {
      id: true,
      numero: true,
      status: true,
      valorCentavos: true,
      mpLinkPagamento: true,
      mpPreferenciaExpiraEm: true,
      concurso: { select: { id: true, nome: true } },
      usuario: { select: { email: true } },
    },
  });
  if (!pedido) return { ok: false, mensagem: "Pedido não encontrado." };
  if (pedido.status !== "PENDENTE") return { ok: false, mensagem: "Este pedido não está aguardando pagamento." };
  const agora = Date.now();
  if (
    pedido.mpLinkPagamento &&
    pedido.mpPreferenciaExpiraEm &&
    pedido.mpPreferenciaExpiraEm.getTime() - agora > FOLGA_MS
  ) {
    return { ok: true, url: pedido.mpLinkPagamento };
  }

  const expira = new Date(agora + VALIDADE_CHECKOUT_MS);
  const retorno = urlDoSite(`/cursos/pedido/${pedido.id}`);
  const base = process.env.BETTER_AUTH_URL ?? "";
  const corpo = {
    items: [
      {
        id: pedido.concurso.id,
        title: `${pedido.concurso.nome} (${NOME_APP})`.slice(0, 250),
        quantity: 1,
        currency_id: "BRL",
        unit_price: pedido.valorCentavos / 100,
      },
    ],
    payer: { email: pedido.usuario.email },
    external_reference: pedido.id,
    back_urls: { success: retorno, pending: retorno, failure: retorno },
    auto_return: "approved",
    // O Mercado Pago só entrega notificação em https público (em
    // desenvolvimento, a página de retorno confere o pagamento).
    ...(base.startsWith("https://")
      ? { notification_url: urlDoSite("/api/pagamentos/mercadopago?source_news=webhooks") }
      : {}),
    expires: true,
    expiration_date_to: expira.toISOString(),
    metadata: { pedido_numero: pedido.numero },
  };
  try {
    const r = await chamar("/checkout/preferences", {
      method: "POST",
      body: JSON.stringify(corpo),
      idempotencia: `pref-${pedido.id}-${Math.floor(agora / VALIDADE_CHECKOUT_MS)}`,
    });
    if (!r.ok) {
      console.error(JSON.stringify({ mercadopago: "preferencia_falhou", status: r.status, pedido: pedido.numero }));
      return { ok: false, mensagem: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." };
    }
    const dados = respostaPreferencia.parse(await r.json());
    await prisma.pedido.updateMany({
      where: { id: pedido.id, status: "PENDENTE" },
      data: { mpPreferenciaId: dados.id, mpLinkPagamento: dados.init_point, mpPreferenciaExpiraEm: expira },
    });
    return { ok: true, url: dados.init_point };
  } catch (erro) {
    console.error(JSON.stringify({ mercadopago: "preferencia_erro", motivo: erro instanceof Error ? erro.name : "?" }));
    return { ok: false, mensagem: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." };
  }
}

const respostaPagamento = z.object({
  id: z.union([z.number(), z.string()]).transform(String),
  status: z.string(),
  external_reference: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  transaction_amount: z.number(),
  currency_id: z.string(),
});

/** Consulta um pagamento na API do Mercado Pago (null se não existe). Erro de rede lança. */
export async function consultarPagamento(id: string): Promise<PagamentoMercadoPago | null> {
  const r = await chamar(`/v1/payments/${encodeURIComponent(id)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}`);
  return respostaPagamento.parse(await r.json());
}

/**
 * Aplica ao pedido o que o pagamento diz (consultado na API, não o que a
 * notificação ou a URL dizem). Idempotente. Devolve um código curto para o log.
 */
const respostaBusca = z.object({
  results: z.array(z.object({ id: z.union([z.number(), z.string()]).transform(String) })).default([]),
});

/** Pagamentos feitos para um pedido (pela referência), do mais novo para o mais antigo. */
export async function buscarPagamentosDoPedido(pedidoId: string): Promise<string[]> {
  if (!z.uuid().safeParse(pedidoId).success) return [];
  const p = new URLSearchParams({
    external_reference: pedidoId,
    sort: "date_created",
    criteria: "desc",
    limit: "10",
  });
  const r = await chamar(`/v1/payments/search?${p.toString()}`);
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}`);
  return respostaBusca
    .parse(await r.json())
    .results.map((x) => x.id)
    .filter((id) => /^\d{1,24}$/.test(id));
}

export async function processarPagamento(pagamentoId: string, pedidoEsperado?: string): Promise<string> {
  const pagamento = await consultarPagamento(pagamentoId);
  if (!pagamento) return "pagamento-inexistente";
  const ref = pagamento.external_reference;
  if (!ref || !z.uuid().safeParse(ref).success) return "sem-referencia";
  if (pedidoEsperado && ref !== pedidoEsperado) return "outro-pedido";
  const pedido = await prisma.pedido.findUnique({
    where: { id: ref },
    select: { id: true, numero: true, valorCentavos: true, mpPagamentoId: true },
  });
  if (!pedido) return "pedido-desconhecido";
  const decisao = decidirPagamento(pagamento, pedido);
  if (decisao.acao === "ignorar") {
    if (decisao.motivo === "valor" || decisao.motivo === "moeda") {
      // Pagamento aprovado com valor errado: ninguém libera; o admin precisa olhar.
      console.warn(JSON.stringify({ mercadopago: "valor_divergente", pedido: pedido.numero, pagamento: pagamentoId }));
    }
    return decisao.motivo;
  }
  if (decisao.acao === "estornar") {
    // Só estorna se for o pagamento que confirmou este pedido.
    if (pedido.mpPagamentoId && pedido.mpPagamentoId !== pagamento.id) return "estorno-de-outro-pagamento";
    return `estorno:${await estornarPedido(prisma, pedido.id)}`;
  }
  const r = await confirmarPedido(prisma, pedido.id, `mercadopago:${pagamento.id}`, new Date(), pagamento.id);
  if (r === "ja-estava" && pedido.mpPagamentoId && pedido.mpPagamentoId !== pagamento.id) {
    // O aluno pagou duas vezes o mesmo pedido: o segundo precisa ser devolvido.
    console.warn(JSON.stringify({ mercadopago: "pagamento_duplicado", pedido: pedido.numero, pagamento: pagamentoId }));
    return "pagamento-duplicado";
  }
  return `confirmar:${r}`;
}
