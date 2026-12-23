import "server-only";
import { liberarTarefa, prisma, registrarOcorrencia, travarTarefa } from "@app/db";
import { z } from "zod";
import { acompanhamentoAtivo, buscarPagamentosDoPedido, processarPagamento } from "./mercadopago";
import { contaRecebedora } from "./mercadopago-conexao";

// Reconciliação dos pedidos avulsos com o Mercado Pago, sem depender da
// notificação: se ela não chegou (ou falhou) e o aluno não voltou à página do
// pedido, é aqui que o pagamento é encontrado; e é aqui que estorno e
// contestação tardios chegam. Roda de hora em hora (rota /api/tarefas/reconciliar,
// chamada pelo agendador) e pelo botão do admin.
//
// Seguro de repetir: quem libera é o mesmo processarPagamento das notificações
// (consulta a API com o token da conta do pedido, confere valor, referência,
// conta e ambiente; confirmar e estornar são idempotentes).
//
// Ciclo 3 (§28): em vez de "os 200 mais recentes" (os antigos nunca eram
// conferidos com o sistema crescendo), cada pedido guarda quando foi conferido
// (mpConferidoEm) e a rodada pega primeiro os NUNCA conferidos e depois os
// conferidos há mais tempo. Uma rodada por vez (trava em `tarefas`), com teto de
// tempo e uma pausa entre chamadas, para não estourar o limite da API nem
// prender o servidor.

const DIA = 24 * 60 * 60 * 1000;
/** Pendentes/cancelados até esta idade são procurados (boleto e Pix tardio podem levar dias). */
const JANELA_ABERTOS_MS = 15 * DIA;
/** Pagos até esta idade são conferidos de novo (contestação no cartão pode chegar em meses). */
const JANELA_PAGOS_MS = 180 * DIA;
/** Falhas seguidas no mesmo pedido até virar ocorrência para o admin. */
const FALHAS_PARA_ALERTA = 5;
const NOME_TAREFA = "reconciliacao";
const TETO_TEMPO_MS = 50_000;
const PAUSA_ENTRE_CHAMADAS_MS = 150;

export type ResumoReconciliacao = {
  ativo: boolean;
  /** Outra rodada estava em andamento: esta não fez nada. */
  emAndamento: boolean;
  pendentesConferidos: number;
  liberados: number;
  pagosConferidos: number;
  estornados: number;
  /** Pedidos que não puderam ser conferidos agora (rede, API fora): ficam para a próxima rodada. */
  falhas: number;
  /** Parou pelo teto de tempo: o resto fica para a próxima rodada (que começa pelos mais antigos). */
  interrompida: boolean;
};

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

export async function reconciliarPedidos(opcoes: { limite?: number; agora?: Date } = {}): Promise<ResumoReconciliacao> {
  const resumo: ResumoReconciliacao = {
    // Também sem conta ativa: os pedidos das contas antigas continuam sendo conferidos.
    ativo: await acompanhamentoAtivo(),
    emAndamento: false,
    pendentesConferidos: 0,
    liberados: 0,
    pagosConferidos: 0,
    estornados: 0,
    falhas: 0,
    interrompida: false,
  };
  if (!resumo.ativo) return resumo;
  const agora = opcoes.agora ?? new Date();
  const limite = z
    .number()
    .int()
    .min(1)
    .max(500)
    .catch(100)
    .parse(opcoes.limite ?? 100);

  if (!(await travarTarefa(prisma, NOME_TAREFA, 10 * 60 * 1000, agora))) {
    return { ...resumo, emAndamento: true };
  }
  const inicio = Date.now();
  const semTempo = () => Date.now() - inicio > TETO_TEMPO_MS;
  let falhouAlgo = false;
  const contaAtual = (await contaRecebedora())?.contaId ?? null;

  // Pedido de antes do Ciclo 3 sem conta gravada: confere na conta que recebe hoje.
  const conferir = async (
    pedido: { id: string; numero: number; mpContaId: string | null },
    acao: () => Promise<void>,
  ) => {
    try {
      await acao();
      await prisma.pedido.update({
        where: { id: pedido.id },
        data: { mpConferidoEm: new Date(), mpFalhasConferencia: 0 },
      });
    } catch (erro) {
      resumo.falhas += 1;
      falhouAlgo = true;
      const p = await prisma.pedido.update({
        where: { id: pedido.id },
        // A tentativa conta como conferida: o pedido vai para o fim da fila e não trava os outros.
        data: { mpConferidoEm: new Date(), mpFalhasConferencia: { increment: 1 } },
        select: { mpFalhasConferencia: true },
      });
      if (p.mpFalhasConferencia >= FALHAS_PARA_ALERTA) {
        await registrarOcorrencia(prisma, {
          tipo: "CONFERENCIA_FALHANDO",
          referencia: pedido.id,
          pedidoId: pedido.id,
          detalhe: `Pedido ${pedido.numero}: ${p.mpFalhasConferencia} conferências seguidas falharam (${erro instanceof Error ? erro.message : "?"}).`,
        });
      }
      console.error(
        JSON.stringify({
          reconciliacao: "falha",
          pedido: pedido.numero,
          motivo: erro instanceof Error ? erro.message : "?",
        }),
      );
    }
    await esperar(PAUSA_ENTRE_CHAMADAS_MS);
  };

  try {
    // 1) Pedidos abertos (e cancelados que podem ter sido pagos depois) que abriram checkout.
    const abertos = await prisma.pedido.findMany({
      where: {
        status: { in: ["PENDENTE", "CANCELADO"] },
        valorCentavos: { gt: 0 },
        mpPreferenciaId: { not: null },
        criadoEm: { gte: new Date(agora.getTime() - JANELA_ABERTOS_MS) },
      },
      // Nunca conferidos primeiro; depois os conferidos há mais tempo.
      orderBy: [{ mpConferidoEm: { sort: "asc", nulls: "first" } }, { criadoEm: "asc" }],
      take: limite,
      select: { id: true, numero: true, mpContaId: true },
    });
    for (const p of abertos) {
      if (semTempo()) {
        resumo.interrompida = true;
        break;
      }
      resumo.pendentesConferidos += 1;
      await conferir(p, async () => {
        const conta = p.mpContaId ?? contaAtual;
        if (!conta) throw new Error("pedido sem conta recebedora");
        for (const pagamentoId of await buscarPagamentosDoPedido(p.id, conta)) {
          const r = await processarPagamento(pagamentoId, { id: p.id, contaId: conta });
          if (r.startsWith("confirmar:liberado")) {
            resumo.liberados += 1;
            break;
          }
        }
      });
    }

    // 2) Pedidos pagos pelo Mercado Pago: estorno e contestação podem chegar depois.
    if (!resumo.interrompida) {
      const pagos = await prisma.pedido.findMany({
        where: {
          status: "PAGO",
          mpPagamentoId: { not: null },
          pagoEm: { gte: new Date(agora.getTime() - JANELA_PAGOS_MS) },
        },
        orderBy: [{ mpConferidoEm: { sort: "asc", nulls: "first" } }, { pagoEm: "asc" }],
        take: limite,
        select: { id: true, numero: true, mpContaId: true, mpPagamentoId: true },
      });
      for (const p of pagos) {
        if (semTempo()) {
          resumo.interrompida = true;
          break;
        }
        resumo.pagosConferidos += 1;
        await conferir(p, async () => {
          const r = await processarPagamento(p.mpPagamentoId as string, {
            id: p.id,
            contaId: p.mpContaId ?? contaAtual,
          });
          if (r.startsWith("estorno:estornado")) resumo.estornados += 1;
        });
      }
    }
  } catch (erro) {
    falhouAlgo = true;
    throw erro;
  } finally {
    const { ativo: _a, emAndamento: _e, ...contagens } = resumo;
    await liberarTarefa(prisma, NOME_TAREFA, JSON.stringify(contagens), falhouAlgo);
  }
  console.info(JSON.stringify({ reconciliacao: "fim", ...resumo }));
  return resumo;
}

/** Situação do agendador para o admin: última rodada e se ele parece parado. */
export async function situacaoReconciliacao() {
  const t = await prisma.tarefa.findUnique({ where: { nome: NOME_TAREFA } });
  if (!t) return null;
  let resumo: Partial<ResumoReconciliacao> = {};
  try {
    resumo = t.ultimoResumo ? JSON.parse(t.ultimoResumo) : {};
  } catch {
    resumo = {};
  }
  // O agendador roda de hora em hora: mais de 3 h sem rodada = parado.
  const parado = !t.ultimoFimEm || Date.now() - t.ultimoFimEm.getTime() > 3 * 60 * 60 * 1000;
  return { ...t, resumo, parado };
}
