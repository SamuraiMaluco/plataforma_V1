import "server-only";
import {
  confirmarPedido,
  decidirPagamento,
  estornarPedido,
  type PagamentoMercadoPago,
  prisma,
  registrarOcorrencia,
} from "@app/db";
import { linkCheckoutConfiavel, numerosDoPagamento } from "@app/validators";
import { z } from "zod";
import { NOME_APP } from "./marca";
import { ambientePagamento, contaRecebedora, contasConhecidas, tokenDaConta } from "./mercadopago-conexao";

// Mercado Pago (Checkout Pro). O aluno paga na página do Mercado Pago; quem
// libera o curso é a notificação (webhook) com assinatura conferida, e mesmo
// assim o pedido só é confirmado depois de consultar o pagamento na API do
// Mercado Pago com o nosso token: nada que chega de fora é aceito como verdade.
// O token vem da conta conectada em Administração (lib/mercadopago-conexao.ts)
// ou, sem ela, de MP_ACCESS_TOKEN. Sem nenhum dos dois, a venda paga volta ao
// modo manual (admin confirma). Cada pedido guarda a conta que o recebe
// (mpContaId): o pagamento só libera se foi para ela, e é sempre consultado
// com o token dela (mesmo depois de trocar a conta ativa).

const API = (process.env.MP_API_URL || "https://api.mercadopago.com").replace(/\/$/, "");

/** Há uma conta do Mercado Pago para receber (o pagamento on-line está ligado). */
export async function mercadoPagoAtivo(): Promise<boolean> {
  return Boolean(await contaRecebedora());
}

/**
 * Há alguma conta (ativa ou do histórico) cujos pagamentos precisam ser acompanhados.
 * Notificação e reconciliação dependem DISTO, não de haver conta ativa: desconectar a
 * conta não pode parar estornos e contestações dos pedidos que ela já recebeu.
 */
export async function acompanhamentoAtivo(): Promise<boolean> {
  return (await mercadoPagoAtivo()) || (await contasConhecidas()).length > 0;
}

/** O link do checkout vale 24 h; reaproveitado enquanto faltar mais de 10 min. */
const VALIDADE_CHECKOUT_MS = 24 * 60 * 60 * 1000;
const FOLGA_MS = 10 * 60 * 1000;

function urlDoSite(caminho: string) {
  return new URL(caminho, process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString();
}

async function chamar(caminho: string, init: RequestInit & { idempotencia?: string; token: string }) {
  const { idempotencia, token, ...resto } = init;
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
  const conta = await contaRecebedora();
  if (!conta) return { ok: false, mensagem: "O pagamento on-line ainda não está disponível." };
  const pedido = await prisma.pedido.findFirst({
    where: { id: pedidoId, usuarioId },
    select: {
      id: true,
      numero: true,
      status: true,
      valorCentavos: true,
      mpLinkPagamento: true,
      mpPreferenciaExpiraEm: true,
      mpContaId: true,
      concurso: { select: { id: true, nome: true } },
      usuario: { select: { email: true } },
    },
  });
  if (!pedido) return { ok: false, mensagem: "Pedido não encontrado." };
  if (pedido.status !== "PENDENTE") return { ok: false, mensagem: "Este pedido não está aguardando pagamento." };
  const agora = Date.now();
  // Reaproveita o link só se ele é da conta que recebe hoje (trocou de conta: link novo).
  if (
    pedido.mpLinkPagamento &&
    pedido.mpContaId === conta.contaId &&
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
      token: conta.token,
      idempotencia: `pref-${pedido.id}-${conta.contaId}-${Math.floor(agora / VALIDADE_CHECKOUT_MS)}`,
    });
    if (!r.ok) {
      console.error(JSON.stringify({ mercadopago: "preferencia_falhou", status: r.status, pedido: pedido.numero }));
      return { ok: false, mensagem: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." };
    }
    const dados = respostaPreferencia.parse(await r.json());
    // Fora de produção, o Mercado Pago simulado dos testes (MP_API_URL) também vale.
    const simulado = ambientePagamento() === "teste" && process.env.MP_API_URL ? new URL(API).origin : null;
    if (!linkCheckoutConfiavel(dados.init_point, simulado)) {
      console.error(JSON.stringify({ mercadopago: "link_checkout_suspeito", pedido: pedido.numero }));
      return { ok: false, mensagem: "Não foi possível abrir o pagamento agora. Tente de novo em instantes." };
    }
    await prisma.pedido.updateMany({
      where: { id: pedido.id, status: "PENDENTE" },
      data: {
        mpPreferenciaId: dados.id,
        mpLinkPagamento: dados.init_point,
        mpPreferenciaExpiraEm: expira,
        mpContaId: conta.contaId,
      },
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
  collector_id: z
    .union([z.number(), z.string()])
    .nullable()
    .optional()
    .transform((v) => (v === null || v === undefined ? null : String(v))),
  live_mode: z
    .boolean()
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});

type PagamentoConsultado = PagamentoMercadoPago & { numeros: ReturnType<typeof numerosDoPagamento> };

/** Consulta um pagamento com o token de uma conta (null se ela não o tem). Erro de rede lança. */
async function consultarNaConta(id: string, token: string): Promise<PagamentoConsultado | null> {
  const r = await chamar(`/v1/payments/${encodeURIComponent(id)}`, { token });
  // 404: não existe nesta conta; 401/403: o pagamento é de outra conta.
  if (r.status === 404 || r.status === 401 || r.status === 403) return null;
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}`);
  const bruto = await r.json();
  return { ...respostaPagamento.parse(bruto), numeros: numerosDoPagamento(bruto ?? {}) };
}

/**
 * Consulta um pagamento. Com a conta do pedido, só nela; sem saber a conta
 * (notificação), tenta a ativa e depois as antigas: pagamento de conta antiga
 * continua sendo encontrado depois da troca.
 */
export async function consultarPagamento(id: string, contaId?: string | null): Promise<PagamentoConsultado | null> {
  const contas = contaId ? [contaId] : await contasConhecidas();
  for (const conta of contas) {
    const token = await tokenDaConta(conta);
    if (!token) continue;
    const p = await consultarNaConta(id, token);
    if (p) return p;
  }
  return null;
}

/**
 * Aplica ao pedido o que o pagamento diz (consultado na API, não o que a
 * notificação ou a URL dizem). Idempotente. Devolve um código curto para o log.
 */
const respostaBusca = z.object({
  results: z.array(z.object({ id: z.union([z.number(), z.string()]).transform(String) })).default([]),
});

/** Pagamentos feitos para um pedido (pela referência) na conta dele, do mais novo para o mais antigo. */
export async function buscarPagamentosDoPedido(pedidoId: string, contaId: string): Promise<string[]> {
  if (!z.uuid().safeParse(pedidoId).success) return [];
  const token = await tokenDaConta(contaId);
  if (!token) throw new Error("Conta do pedido sem token");
  const p = new URLSearchParams({
    external_reference: pedidoId,
    sort: "date_created",
    criteria: "desc",
    limit: "10",
  });
  const r = await chamar(`/v1/payments/search?${p.toString()}`, { token });
  if (!r.ok) throw new Error(`Mercado Pago respondeu ${r.status}`);
  return respostaBusca
    .parse(await r.json())
    .results.map((x) => x.id)
    .filter((id) => /^\d{1,24}$/.test(id));
}

const TIPO_OCORRENCIA = {
  valor: "VALOR_DIVERGENTE",
  moeda: "MOEDA_DIVERGENTE",
  conta: "CONTA_DIVERGENTE",
  ambiente: "AMBIENTE_DIVERGENTE",
} as const;

/**
 * Aplica ao pedido o que o pagamento diz (consultado na API, não o que a
 * notificação ou a URL dizem). Idempotente. Devolve um código curto para o log.
 * Pagamento que movimentou dinheiro e não bate (valor, moeda, conta, ambiente,
 * pago duas vezes) vira ocorrência para o admin, persistente.
 */
export async function processarPagamento(
  pagamentoId: string,
  pedidoEsperado?: { id: string; contaId: string | null },
): Promise<string> {
  const pagamento = await consultarPagamento(pagamentoId, pedidoEsperado?.contaId);
  if (!pagamento) return "pagamento-inexistente";
  const ref = pagamento.external_reference;
  if (!ref || !z.uuid().safeParse(ref).success) return "sem-referencia";
  if (pedidoEsperado && ref !== pedidoEsperado.id) return "outro-pedido";
  const pedido = await prisma.pedido.findUnique({
    where: { id: ref },
    select: { id: true, numero: true, valorCentavos: true, mpPagamentoId: true, mpContaId: true },
  });
  if (!pedido) return "pedido-desconhecido";
  // Pedido de antes do Ciclo 3 sem conta gravada: vale a conta que recebe hoje.
  const contaEsperada = pedido.mpContaId ?? (await contaRecebedora())?.contaId ?? null;
  const decisao = decidirPagamento(pagamento, pedido, { contaEsperada, ambiente: ambientePagamento() });
  if (decisao.acao === "ignorar") {
    const tipo = TIPO_OCORRENCIA[decisao.motivo as keyof typeof TIPO_OCORRENCIA];
    const moveuDinheiro = ["approved", "refunded", "charged_back"].includes(pagamento.status);
    if (tipo && moveuDinheiro) {
      // Ninguém libera; o admin precisa olhar (e devolver, se for o caso).
      await registrarOcorrencia(prisma, {
        tipo,
        referencia: pagamento.id,
        pedidoId: pedido.id,
        detalhe: `Pedido ${pedido.numero}: ${pagamento.status}, ${pagamento.currency_id} ${pagamento.transaction_amount}, conta ${pagamento.collector_id ?? "?"}, live_mode ${pagamento.live_mode}`,
      });
      console.warn(JSON.stringify({ mercadopago: "ocorrencia", tipo, pedido: pedido.numero }));
    }
    return decisao.motivo;
  }
  if (decisao.acao === "estornar") {
    // Só estorna se for o pagamento que confirmou este pedido.
    if (pedido.mpPagamentoId && pedido.mpPagamentoId !== pagamento.id) {
      await registrarOcorrencia(prisma, {
        tipo: "ESTORNO_DE_OUTRO_PAGAMENTO",
        referencia: pagamento.id,
        pedidoId: pedido.id,
        detalhe: `Pedido ${pedido.numero}: estorno de um pagamento que não foi o que liberou o curso.`,
      });
      return "estorno-de-outro-pagamento";
    }
    const tipoEstorno = pagamento.status === "charged_back" ? "contestacao" : "estorno";
    return `estorno:${await estornarPedido(prisma, pedido.id, new Date(), tipoEstorno)}`;
  }
  const r = await confirmarPedido(prisma, pedido.id, `mercadopago:${pagamento.id}`, new Date(), pagamento.id);
  // Números reais do pagamento que liberou (taxa, líquido, aprovação, liberação do dinheiro).
  // Atualizados a cada conferência: a data de liberação e a taxa podem mudar.
  if (r === "liberado" || (r === "ja-estava" && (!pedido.mpPagamentoId || pedido.mpPagamentoId === pagamento.id))) {
    const n = pagamento.numeros;
    await prisma.pedido.updateMany({
      where: { id: pedido.id, mpPagamentoId: pagamento.id },
      data: {
        mpTaxaCentavos: n.taxaCentavos,
        mpLiquidoCentavos: n.liquidoCentavos,
        mpAprovadoEm: n.aprovadoEm,
        mpLiberacaoEm: n.liberacaoEm,
      },
    });
  }
  if (r === "ja-estava" && pedido.mpPagamentoId && pedido.mpPagamentoId !== pagamento.id) {
    // O aluno pagou duas vezes o mesmo pedido: o segundo precisa ser devolvido (pelo admin).
    await registrarOcorrencia(prisma, {
      tipo: "PAGAMENTO_DUPLICADO",
      referencia: pagamento.id,
      pedidoId: pedido.id,
      detalhe: `Pedido ${pedido.numero} já estava pago pelo pagamento ${pedido.mpPagamentoId}. Devolver este.`,
    });
    console.warn(JSON.stringify({ mercadopago: "pagamento_duplicado", pedido: pedido.numero }));
    return "pagamento-duplicado";
  }
  return `confirmar:${r}`;
}
