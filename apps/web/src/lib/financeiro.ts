import "server-only";
import { prisma } from "@app/db";
import {
  type DespesaParaCalculo,
  despesasPorMes,
  inicioDoMes,
  type LinhaMes,
  mesEmSaoPaulo,
  mesesEntre,
  resumoPorMes,
  somarMes,
} from "@app/validators";

// Números do Financeiro (só admin chama: a página confere exigirAdmin antes).
// Receita = pedidos PAGOS, pelo mês do pagamento em Brasília. Despesas = as
// lançadas pelo admin (avulsas no mês delas, mensais em todo mês ativo).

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

export async function numerosFinanceiros(meses: string[]) {
  const inicio = inicioDoMes(meses[0] as string);
  const fim = inicioDoMes(somarMes(meses.at(-1) as string, 1));
  const [porMes, despesas, pendentes, porCurso] = await Promise.all([
    // Soma por mês no horário de Brasília (pagoEm é gravado em UTC).
    prisma.$queryRaw<{ mes: string; total: bigint }[]>`
      SELECT to_char(("pagoEm" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') AS mes,
             sum("valorCentavos") AS total
      FROM pedidos
      WHERE status = 'PAGO' AND "pagoEm" >= ${inicio} AND "pagoEm" < ${fim}
      GROUP BY 1`,
    // Todas as que podem pesar no período (avulsas dentro dele; mensais que começaram antes do fim).
    prisma.despesa.findMany({
      where: {
        data: { lt: fim },
        OR: [
          { mensal: true, OR: [{ ate: null }, { ate: { gte: inicio } }] },
          { mensal: false, data: { gte: inicio } },
        ],
      },
      select: { valorCentavos: true, data: true, mensal: true, ate: true, categoria: true },
    }),
    prisma.pedido.aggregate({ where: { status: "PENDENTE" }, _sum: { valorCentavos: true }, _count: { _all: true } }),
    prisma.pedido.groupBy({
      by: ["concursoId"],
      where: { status: "PAGO", pagoEm: { gte: inicio, lt: fim } },
      _sum: { valorCentavos: true },
      _count: { _all: true },
    }),
  ]);

  const receitas = new Map(porMes.map((r) => [r.mes, Number(r.total)]));
  const paraCalculo: (DespesaParaCalculo & { categoria: string })[] = despesas.map((d) => ({
    valorCentavos: d.valorCentavos,
    data: dia(d.data),
    mensal: d.mensal,
    ate: d.ate ? dia(d.ate) : null,
    categoria: d.categoria,
  }));
  const linhas: LinhaMes[] = resumoPorMes(receitas, despesasPorMes(paraCalculo, meses), meses);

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

  return {
    linhas,
    bruta: linhas.reduce((t, l) => t + l.bruta, 0),
    despesas: linhas.reduce((t, l) => t + l.despesas, 0),
    liquida: linhas.reduce((t, l) => t + l.liquida, 0),
    pendente: { valor: pendentes._sum.valorCentavos ?? 0, quantidade: pendentes._count._all },
    porCurso: porCurso
      .map((c) => ({
        nome: nome.get(c.concursoId) ?? "Curso apagado",
        valor: c._sum.valorCentavos ?? 0,
        vendas: c._count._all,
      }))
      .sort((a, b) => b.valor - a.valor),
    porCategoria: [...categorias.entries()]
      .map(([categoria, valor]) => ({ categoria, valor }))
      .sort((a, b) => b.valor - a.valor),
  };
}
