import "server-only";
import { Prisma, prisma } from "@app/db";
import {
  type DespesaParaCalculo,
  despesasPorMes,
  inicioDoMes,
  type LinhaMes,
  mesEmSaoPaulo,
  mesesEntre,
  resumoFinanceiroPorMes,
  somarMes,
  ticketMedio,
  totalDoPeriodo,
  type VendasDoMes,
} from "@app/validators";

// Números do Financeiro (só admin chama: a página confere exigirAdmin antes).
// Definições em packages/validators/src/financeiro.ts (LinhaMes). Datas, todas
// no horário de Brasília:
// - venda: data da APROVAÇÃO (date_approved do Mercado Pago; sem ela, a confirmação);
// - reembolso: data do estorno/contestação;
// - a receber: data em que o Mercado Pago libera o dinheiro (money_release_date);
// - pendente: pedido criado e ainda não pago (data de criação).
// Somas feitas no banco (escala com o volume); taxas só as informadas pelo Mercado Pago.

export const PERIODOS = {
  "12m": "Últimos 12 meses",
  "6m": "Últimos 6 meses",
  ano: "Este ano",
  mes: "Este mês",
} as const;
export type Periodo = keyof typeof PERIODOS;

export function mesesDoPeriodo(periodo: Periodo, agora = new Date()): string[] {
  const atual = mesEmSaoPaulo(agora);
  const inicio =
    periodo === "mes"
      ? atual
      : periodo === "ano"
        ? `${atual.slice(0, 4)}-01`
        : somarMes(atual, periodo === "6m" ? -5 : -11);
  return mesesEntre(inicio, atual);
}

const dia = (d: Date) => d.toISOString().slice(0, 10);
const MES_SP = (coluna: Prisma.Sql) =>
  Prisma.sql`to_char((${coluna} AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM')`;
const APROVACAO = Prisma.sql`COALESCE("mpAprovadoEm", "pagoEm")`;

export async function numerosFinanceiros(meses: string[], cursoId?: string) {
  const inicio = inicioDoMes(meses[0] as string);
  const fim = inicioDoMes(somarMes(meses.at(-1) as string, 1));
  const doCurso = cursoId ? Prisma.sql`AND "concursoId" = ${cursoId}::uuid` : Prisma.empty;
  const agora = new Date();
  const [vendas, reembolsos, despesas, pendentes, aReceber, porCurso, ocorrencias] = await Promise.all([
    prisma.$queryRaw<{ mes: string; bruta: bigint; taxas: bigint; vendas: bigint; sem_taxa: bigint }[]>`
      SELECT ${MES_SP(APROVACAO)} AS mes,
             sum("valorCentavos") AS bruta,
             coalesce(sum("mpTaxaCentavos") FILTER (WHERE status = 'PAGO'), 0) AS taxas,
             count(*) AS vendas,
             count(*) FILTER (WHERE status = 'PAGO' AND "mpTaxaCentavos" IS NULL) AS sem_taxa
      FROM pedidos
      WHERE status IN ('PAGO', 'ESTORNADO') AND "valorCentavos" > 0
        AND ${APROVACAO} >= ${inicio} AND ${APROVACAO} < ${fim} ${doCurso}
      GROUP BY 1`,
    prisma.$queryRaw<
      { mes: string; total: bigint; contestacoes: bigint; estornos: bigint; qtd_contestacoes: bigint }[]
    >`
      SELECT ${MES_SP(Prisma.sql`"estornadoEm"`)} AS mes,
             sum("valorCentavos") AS total,
             coalesce(sum("valorCentavos") FILTER (WHERE "estornoTipo" = 'contestacao'), 0) AS contestacoes,
             count(*) FILTER (WHERE "estornoTipo" IS DISTINCT FROM 'contestacao') AS estornos,
             count(*) FILTER (WHERE "estornoTipo" = 'contestacao') AS qtd_contestacoes
      FROM pedidos
      WHERE status = 'ESTORNADO' AND "valorCentavos" > 0
        AND "estornadoEm" >= ${inicio} AND "estornadoEm" < ${fim} ${doCurso}
      GROUP BY 1`,
    // Todas as que podem pesar no período (avulsas dentro dele; mensais que começaram antes do fim).
    // Despesas não são por curso: com filtro de curso, ficam de fora (ver a tela).
    cursoId
      ? Promise.resolve([])
      : prisma.despesa.findMany({
          where: {
            data: { lt: fim },
            OR: [
              { mensal: true, OR: [{ ate: null }, { ate: { gte: inicio } }] },
              { mensal: false, data: { gte: inicio } },
            ],
          },
          select: { valorCentavos: true, data: true, mensal: true, ate: true, categoria: true },
        }),
    prisma.pedido.aggregate({
      where: { status: "PENDENTE", valorCentavos: { gt: 0 }, ...(cursoId ? { concursoId: cursoId } : {}) },
      _sum: { valorCentavos: true },
      _count: { _all: true },
    }),
    // Vendido e aprovado, mas o Mercado Pago ainda não liberou o dinheiro na conta.
    prisma.pedido.aggregate({
      where: { status: "PAGO", mpLiberacaoEm: { gt: agora }, ...(cursoId ? { concursoId: cursoId } : {}) },
      _sum: { mpLiquidoCentavos: true },
      _count: { _all: true, mpLiquidoCentavos: true },
    }),
    prisma.$queryRaw<{ concursoId: string; bruta: bigint; vendas: bigint; estornadas: bigint }[]>`
      SELECT "concursoId", sum("valorCentavos") AS bruta, count(*) AS vendas,
             count(*) FILTER (WHERE status = 'ESTORNADO') AS estornadas
      FROM pedidos
      WHERE status IN ('PAGO', 'ESTORNADO') AND "valorCentavos" > 0
        AND ${APROVACAO} >= ${inicio} AND ${APROVACAO} < ${fim} ${doCurso}
      GROUP BY 1`,
    prisma.ocorrenciaPagamento.groupBy({ by: ["tipo"], where: { resolvidaEm: null }, _count: { _all: true } }),
  ]);

  const porMesVendas = new Map<string, VendasDoMes>(
    vendas.map((v) => [v.mes, { bruta: Number(v.bruta), taxas: Number(v.taxas) }]),
  );
  const porMesReembolsos = new Map(reembolsos.map((r) => [r.mes, Number(r.total)]));
  const paraCalculo: (DespesaParaCalculo & { categoria: string })[] = despesas.map((d) => ({
    valorCentavos: d.valorCentavos,
    data: dia(d.data),
    mensal: d.mensal,
    ate: d.ate ? dia(d.ate) : null,
    categoria: d.categoria,
  }));
  const linhas: LinhaMes[] = resumoFinanceiroPorMes(
    porMesVendas,
    porMesReembolsos,
    despesasPorMes(paraCalculo, meses),
    meses,
  );

  // Despesas do período por categoria.
  const categorias = new Map<string, number>();
  for (const d of paraCalculo) {
    const total = [...despesasPorMes([d], meses).values()].reduce((a, b) => a + b, 0);
    if (total > 0) categorias.set(d.categoria, (categorias.get(d.categoria) ?? 0) + total);
  }

  const cursos = await prisma.concurso.findMany({
    where: { id: { in: porCurso.map((c) => c.concursoId) } },
    select: { id: true, nome: true },
  });
  const nome = new Map(cursos.map((c) => [c.id, c.nome]));
  const qtdVendas = vendas.reduce((t, v) => t + Number(v.vendas), 0);
  const total = totalDoPeriodo(linhas);
  const ocorrencia = (tipos: string[]) =>
    ocorrencias.filter((o) => tipos.includes(o.tipo)).reduce((t, o) => t + o._count._all, 0);

  return {
    linhas,
    ...total,
    vendas: qtdVendas,
    ticketMedio: ticketMedio(total.bruta, qtdVendas),
    vendasSemTaxa: vendas.reduce((t, v) => t + Number(v.sem_taxa), 0),
    estornos: reembolsos.reduce((t, r) => t + Number(r.estornos), 0),
    contestacoes: reembolsos.reduce((t, r) => t + Number(r.qtd_contestacoes), 0),
    valorContestacoes: reembolsos.reduce((t, r) => t + Number(r.contestacoes), 0),
    pendente: { valor: pendentes._sum.valorCentavos ?? 0, quantidade: pendentes._count._all },
    aReceber: {
      valor: aReceber._sum.mpLiquidoCentavos ?? 0,
      quantidade: aReceber._count._all,
      semValor: aReceber._count._all - aReceber._count.mpLiquidoCentavos,
    },
    divergentes: ocorrencia(["VALOR_DIVERGENTE", "MOEDA_DIVERGENTE", "CONTA_DIVERGENTE", "AMBIENTE_DIVERGENTE"]),
    duplicados: ocorrencia(["PAGAMENTO_DUPLICADO"]),
    despesasPorCurso: !cursoId,
    porCurso: porCurso
      .map((c) => ({
        id: c.concursoId,
        nome: nome.get(c.concursoId) ?? "Curso apagado",
        valor: Number(c.bruta),
        vendas: Number(c.vendas),
        estornadas: Number(c.estornadas),
      }))
      .sort((a, b) => b.valor - a.valor),
    porCategoria: [...categorias.entries()]
      .map(([categoria, valor]) => ({ categoria, valor }))
      .sort((a, b) => b.valor - a.valor),
  };
}
