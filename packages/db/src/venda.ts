import type { PrismaClient } from "./generated/prisma/client";

// Regras da venda de cursos, num lugar só. Quem confirma o pagamento é a
// notificação verificada do Mercado Pago (lib/mercadopago.ts); sem o Mercado
// Pago configurado, o admin em Financeiro › Pedidos. Os dois chamam a mesma
// confirmarPedido. Só a matrícula dá acesso.

export type ResultadoPedido =
  | { ok: true; pedidoId: string; liberado: boolean }
  | { ok: false; motivo: "curso-indisponivel" | "ja-tem-vitalicio" };

/** Soma meses a uma data (fim do mês ajusta: 31/01 + 1 mês = 28 ou 29/02). */
export function somarMeses(data: Date, meses: number): Date {
  const r = new Date(data);
  const dia = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(dia, ultimo));
  return r;
}

/** Matrícula vale se é vitalícia ou ainda não venceu. */
export function matriculaValida(m: { expiraEm: Date | null } | null | undefined, agora = new Date()): boolean {
  return Boolean(m && (m.expiraEm === null || m.expiraEm > agora));
}

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

/**
 * Trava (até o fim da transação) as operações de acesso de UM aluno num curso:
 * pedido, confirmação, cortesia e estorno do mesmo par rodam um de cada vez.
 * Sem ela, duas liberações juntas liam a mesma data e uma "comia" os meses da outra.
 * Trava consultiva do Postgres: não bloqueia outras linhas nem outros alunos.
 */
async function travarAcesso(tx: Tx, usuarioId: string, concursoId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`acesso:${usuarioId}:${concursoId}`}, 0))`;
}

/**
 * Dá (ou estende) o acesso. Vitalício não perde para período. Período soma a
 * partir do fim atual se ainda vale, senão a partir de agora.
 */
async function matricular(tx: Tx, usuarioId: string, concursoId: string, acessoMeses: number | null, agora: Date) {
  await travarAcesso(tx, usuarioId, concursoId);
  const atual = await tx.matricula.findUnique({
    where: { usuarioId_concursoId: { usuarioId, concursoId } },
    select: { expiraEm: true },
  });
  let expiraEm: Date | null;
  if (acessoMeses === null || (atual && atual.expiraEm === null)) expiraEm = null;
  else {
    const base = atual?.expiraEm && atual.expiraEm > agora ? atual.expiraEm : agora;
    expiraEm = somarMeses(base, acessoMeses);
  }
  await tx.matricula.upsert({
    where: { usuarioId_concursoId: { usuarioId, concursoId } },
    create: { usuarioId, concursoId, expiraEm, inicioEm: agora },
    // Renovação de matrícula vencida: o acesso recomeça agora.
    update: { expiraEm, ...(atual && !matriculaValida(atual, agora) ? { inicioEm: agora } : {}) },
  });
}

/**
 * O aluno pede um curso. Preço e acesso são fotografados no pedido.
 * Curso grátis (preço 0) libera na hora. Pedido aberto repetido devolve o mesmo.
 */
export async function criarPedido(
  prisma: PrismaClient,
  usuarioId: string,
  concursoId: string,
  agora = new Date(),
): Promise<ResultadoPedido> {
  return prisma.$transaction(async (tx) => {
    const curso = await tx.concurso.findFirst({
      where: { id: concursoId, status: "PUBLICADO", precoCentavos: { not: null } },
      select: { precoCentavos: true, acessoMeses: true },
    });
    if (!curso || curso.precoCentavos === null) return { ok: false, motivo: "curso-indisponivel" } as const;
    // Dois cliques juntos: o segundo espera o primeiro e encontra o pedido aberto.
    await travarAcesso(tx, usuarioId, concursoId);
    const atual = await tx.matricula.findUnique({
      where: { usuarioId_concursoId: { usuarioId, concursoId } },
      select: { expiraEm: true },
    });
    // Vitalício já é para sempre: não há o que comprar de novo.
    if (atual && atual.expiraEm === null) return { ok: false, motivo: "ja-tem-vitalicio" } as const;

    const aberto = await tx.pedido.findFirst({
      where: { usuarioId, concursoId, status: "PENDENTE" },
      select: { id: true },
    });
    if (aberto) return { ok: true, pedidoId: aberto.id, liberado: false } as const;

    const gratis = curso.precoCentavos === 0;
    const pedido = await tx.pedido.create({
      data: {
        usuarioId,
        concursoId,
        valorCentavos: curso.precoCentavos,
        acessoMeses: curso.acessoMeses,
        ...(gratis ? { status: "PAGO", pagoEm: agora, confirmadoPor: "gratis" } : {}),
      },
      select: { id: true },
    });
    if (gratis) await matricular(tx, usuarioId, concursoId, curso.acessoMeses, agora);
    return { ok: true, pedidoId: pedido.id, liberado: gratis } as const;
  });
}

/**
 * Pagamento confirmado: o pedido vira matrícula. Idempotente (o webhook pode
 * chegar duas vezes; dois admins podem clicar juntos): só o primeiro libera.
 */
export async function confirmarPedido(
  prisma: PrismaClient,
  pedidoId: string,
  confirmadoPor: string,
  agora = new Date(),
  pagamentoId?: string,
): Promise<"liberado" | "ja-estava" | "nao-encontrado" | "estornado"> {
  return prisma.$transaction(async (tx) => {
    const pedido = await tx.pedido.findUnique({
      where: { id: pedidoId },
      select: { status: true, usuarioId: true, concursoId: true, acessoMeses: true },
    });
    if (!pedido) return "nao-encontrado";
    if (pedido.status === "PAGO") return "ja-estava";
    await travarAcesso(tx, pedido.usuarioId, pedido.concursoId);
    // Estornado não volta a valer sozinho (o dinheiro já foi devolvido).
    if (pedido.status === "ESTORNADO") return "estornado";
    // Só passa de PENDENTE (ou CANCELADO, se o pagamento chegou depois) para PAGO uma vez.
    const r = await tx.pedido.updateMany({
      where: { id: pedidoId, status: { in: ["PENDENTE", "CANCELADO"] } },
      data: {
        status: "PAGO",
        pagoEm: agora,
        confirmadoPor,
        canceladoEm: null,
        ...(pagamentoId ? { mpPagamentoId: pagamentoId } : {}),
      },
    });
    if (r.count === 0) return "ja-estava";
    await matricular(tx, pedido.usuarioId, pedido.concursoId, pedido.acessoMeses, agora);
    return "liberado";
  });
}

/** Cancela um pedido ainda aberto (aluno desistiu, pagamento não veio). */
export async function cancelarPedido(
  prisma: PrismaClient,
  pedidoId: string,
  agora = new Date(),
  usuarioId?: string,
): Promise<boolean> {
  const r = await prisma.pedido.updateMany({
    where: { id: pedidoId, status: "PENDENTE", ...(usuarioId ? { usuarioId } : {}) },
    data: { status: "CANCELADO", canceladoEm: agora },
  });
  return r.count === 1;
}

/**
 * Admin dá o curso a um aluno (cortesia, aluno antigo, pagamento por fora).
 * Fica registrado como pedido pago de R$ 0, com quem concedeu.
 */
export async function concederCurso(
  prisma: PrismaClient,
  usuarioId: string,
  concursoId: string,
  por: string,
  agora = new Date(),
): Promise<"concedido" | "curso-nao-encontrado"> {
  return prisma.$transaction(async (tx) => {
    const curso = await tx.concurso.findUnique({ where: { id: concursoId }, select: { acessoMeses: true } });
    if (!curso) return "curso-nao-encontrado";
    await travarAcesso(tx, usuarioId, concursoId);
    // Pedido aberto do mesmo curso perde o sentido: fica cancelado.
    await tx.pedido.updateMany({
      where: { usuarioId, concursoId, status: "PENDENTE" },
      data: { status: "CANCELADO", canceladoEm: agora },
    });
    await tx.pedido.create({
      data: {
        usuarioId,
        concursoId,
        valorCentavos: 0,
        acessoMeses: curso.acessoMeses,
        status: "PAGO",
        pagoEm: agora,
        confirmadoPor: `cortesia:${por}`,
      },
    });
    await matricular(tx, usuarioId, concursoId, curso.acessoMeses, agora);
    return "concedido";
  });
}

/**
 * Refaz a matrícula depois de um estorno: parte da BASE (acesso que não veio de
 * pedido: matrícula antiga) e soma os pedidos pagos que restaram, na ordem em que
 * foram pagos (mesma regra de matricular). Assim o estorno tira só o que o pedido
 * estornado deu. Sem base e sem pedidos, a matrícula some.
 */
async function recalcularMatricula(tx: Tx, usuarioId: string, concursoId: string) {
  await travarAcesso(tx, usuarioId, concursoId);
  const [matricula, pagos] = await Promise.all([
    tx.matricula.findUnique({
      where: { usuarioId_concursoId: { usuarioId, concursoId } },
      select: { baseOrigem: true, baseInicioEm: true, baseExpiraEm: true },
    }),
    tx.pedido.findMany({
      where: { usuarioId, concursoId, status: "PAGO", pagoEm: { not: null } },
      orderBy: { pagoEm: "asc" },
      select: { acessoMeses: true, pagoEm: true },
    }),
  ]);
  const temBase = Boolean(matricula?.baseOrigem && matricula.baseInicioEm);
  if (!temBase && pagos.length === 0) {
    await tx.matricula.deleteMany({ where: { usuarioId, concursoId } });
    return;
  }
  // undefined = nenhum acesso ainda; null = vitalício; data = vence nela.
  let expiraEm: Date | null | undefined = temBase ? (matricula?.baseExpiraEm ?? null) : undefined;
  let inicioEm = (temBase ? matricula?.baseInicioEm : pagos[0]?.pagoEm) as Date;
  for (const p of pagos) {
    const pagoEm = p.pagoEm as Date;
    if (expiraEm === null) continue;
    if (p.acessoMeses === null) {
      expiraEm = null;
      continue;
    }
    const continua = expiraEm !== undefined && expiraEm > pagoEm;
    if (!continua) inicioEm = pagoEm;
    expiraEm = somarMeses(continua ? (expiraEm as Date) : pagoEm, p.acessoMeses);
  }
  await tx.matricula.upsert({
    where: { usuarioId_concursoId: { usuarioId, concursoId } },
    create: { usuarioId, concursoId, inicioEm, expiraEm: expiraEm ?? null },
    update: { inicioEm, expiraEm: expiraEm ?? null },
  });
}

/**
 * Pagamento devolvido (estorno ou contestação no cartão): o pedido vira
 * ESTORNADO e o acesso que ele deu sai (a matrícula é refeita com os outros
 * pedidos pagos). Idempotente.
 */
export async function estornarPedido(
  prisma: PrismaClient,
  pedidoId: string,
  agora = new Date(),
  tipo: "estorno" | "contestacao" | "admin" = "estorno",
): Promise<"estornado" | "ja-estava" | "nao-pago" | "nao-encontrado"> {
  return prisma.$transaction(async (tx) => {
    const pedido = await tx.pedido.findUnique({
      where: { id: pedidoId },
      select: { status: true, usuarioId: true, concursoId: true },
    });
    if (!pedido) return "nao-encontrado";
    if (pedido.status === "ESTORNADO") return "ja-estava";
    if (pedido.status !== "PAGO") return "nao-pago";
    const r = await tx.pedido.updateMany({
      where: { id: pedidoId, status: "PAGO" },
      data: { status: "ESTORNADO", estornadoEm: agora, estornoTipo: tipo },
    });
    if (r.count === 0) return "ja-estava";
    await recalcularMatricula(tx, pedido.usuarioId, pedido.concursoId);
    return "estornado";
  });
}
