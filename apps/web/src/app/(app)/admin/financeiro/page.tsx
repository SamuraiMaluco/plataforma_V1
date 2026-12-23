import { prisma } from "@app/db";
import { formatarPreco } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { mesesDoPeriodo, numerosFinanceiros, PERIODOS, type Periodo } from "@/lib/financeiro";
import { exigirAdmin } from "@/lib/sessao";
import { SubabasFinanceiro } from "../abas-admin";
import { GraficoFinanceiro } from "./grafico";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Financeiro" };

const reais = (c: number) => (c < 0 ? `− ${formatarPreco(-c)}` : c === 0 ? "R$ 0,00" : formatarPreco(c));

export default async function PaginaFinanceiro({ searchParams }: PageProps<"/admin/financeiro">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const busca = await searchParams;
  const periodo: Periodo =
    typeof busca.periodo === "string" && busca.periodo in PERIODOS ? (busca.periodo as Periodo) : "12m";
  const cursoId = z.uuid().safeParse(busca.curso).success ? (busca.curso as string) : undefined;
  const meses = mesesDoPeriodo(periodo);
  const [n, cursos] = await Promise.all([
    numerosFinanceiros(meses, cursoId),
    prisma.concurso.findMany({
      where: { precoCentavos: { gt: 0 } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
  ]);
  const pagos = n.porCurso.filter((c) => c.valor > 0);
  const link = (p: Periodo, curso?: string) => {
    const q = new URLSearchParams({ periodo: p });
    if (curso) q.set("curso", curso);
    return `/admin/financeiro?${q.toString()}` as const;
  };
  const vendasTexto = `${n.vendas} ${n.vendas === 1 ? "venda" : "vendas"}`;

  // Indicadores principais (definições em packages/validators/src/financeiro.ts).
  const principais = [
    { rotulo: "Faturamento bruto", valor: reais(n.bruta), apoio: `${vendasTexto} aprovadas no período` },
    {
      rotulo: "Receita líquida",
      valor: reais(n.liquida),
      apoio: "bruto − taxas − reembolsos",
      negativo: n.liquida < 0,
    },
    ...(n.despesasPorCurso
      ? [
          { rotulo: "Despesas operacionais", valor: reais(n.despesas), apoio: "lançadas por você" },
          {
            rotulo: "Resultado operacional",
            valor: reais(n.resultado),
            apoio: "receita líquida − despesas",
            negativo: n.resultado < 0,
          },
        ]
      : []),
  ];
  const detalhes = [
    {
      rotulo: "Taxas do Mercado Pago",
      valor: reais(n.taxas),
      apoio: n.vendasSemTaxa
        ? `informadas por ele; ${n.vendasSemTaxa} ${n.vendasSemTaxa === 1 ? "venda sem taxa informada" : "vendas sem taxa informada"}`
        : "informadas pelo Mercado Pago",
    },
    { rotulo: "Ticket médio", valor: n.ticketMedio === null ? "—" : reais(n.ticketMedio), apoio: "bruto ÷ vendas" },
    {
      rotulo: "Reembolsos",
      valor: reais(n.reembolsos),
      apoio: `${n.estornos} ${n.estornos === 1 ? "estorno" : "estornos"} e ${n.contestacoes} ${n.contestacoes === 1 ? "contestação" : "contestações"}${n.valorContestacoes ? ` (${reais(n.valorContestacoes)})` : ""}`,
    },
    {
      rotulo: "A receber",
      valor: reais(n.aReceber.valor),
      apoio: n.aReceber.quantidade
        ? `${n.aReceber.quantidade} ${n.aReceber.quantidade === 1 ? "venda aprovada" : "vendas aprovadas"} que o Mercado Pago ainda não liberou${n.aReceber.semValor ? ` (${n.aReceber.semValor} sem valor informado)` : ""}`
        : "nada esperando liberação",
    },
    {
      rotulo: "Pagamentos pendentes",
      valor: reais(n.pendente.valor),
      apoio: `${n.pendente.quantidade} ${n.pendente.quantidade === 1 ? "pedido aguardando" : "pedidos aguardando"} pagamento (hoje)`,
    },
    {
      rotulo: "Divergentes e duplicados",
      valor: String(n.divergentes + n.duplicados),
      apoio: `${n.divergentes} ${n.divergentes === 1 ? "divergente" : "divergentes"}, ${n.duplicados} ${n.duplicados === 1 ? "duplicado" : "duplicados"} em aberto`,
      alerta: n.divergentes + n.duplicados > 0,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <SubabasFinanceiro />
      <CabecalhoSecao
        titulo="Financeiro"
        descricao="Vendas pela data de aprovação, reembolsos pela data da devolução, no horário de Brasília. Taxas e valores a receber são os informados pelo Mercado Pago: nada é estimado. Faturamento bruto não é lucro."
      />
      <div className="flex flex-col gap-3">
        <nav aria-label="Período" className="flex flex-wrap gap-1.5 text-sm">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <Link
              key={p}
              href={link(p, cursoId)}
              aria-current={p === periodo ? "page" : undefined}
              className={`rounded-full border px-3 py-1 ${p === periodo ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
            >
              {PERIODOS[p]}
            </Link>
          ))}
        </nav>
        <form action="/admin/financeiro" className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="periodo" value={periodo} />
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Curso
            <select
              name="curso"
              defaultValue={cursoId ?? ""}
              className="min-h-11 rounded-xl border-[1.5px] border-borda-forte bg-cartao px-3 text-[15px]"
            >
              <option value="">Todos os cursos</option>
              {cursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-hover"
          >
            Filtrar
          </button>
        </form>
        {cursoId ? (
          <p className="text-[13px] text-secundario">
            Filtrado por curso: as despesas não são por curso e ficam de fora (o resultado operacional só aparece com
            todos os cursos).
          </p>
        ) : null}
      </div>

      <dl className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
        {principais.map((t) => (
          <Cartao key={t.rotulo} className="px-5 py-4">
            <dt className="text-[13px] font-medium text-secundario">{t.rotulo}</dt>
            <dd className={`mt-1 text-[26px] font-semibold tracking-[-0.02em] ${t.negativo ? "text-erro" : ""}`}>
              {t.valor}
            </dd>
            <dd className="text-[12px] text-secundario">{t.apoio}</dd>
          </Cartao>
        ))}
      </dl>
      <dl className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-6 gap-y-4 rounded-cartao border border-borda bg-cartao px-5 py-4">
        {detalhes.map((t) => (
          <div key={t.rotulo}>
            <dt className="text-[13px] font-medium text-secundario">{t.rotulo}</dt>
            <dd className={`mt-0.5 text-[19px] font-semibold ${t.alerta ? "text-erro" : ""}`}>
              {t.alerta ? (
                <Link href="/admin/financeiro/pedidos" className="underline underline-offset-4">
                  {t.valor}
                </Link>
              ) : (
                t.valor
              )}
            </dd>
            <dd className="text-[12px] text-secundario">{t.apoio}</dd>
          </div>
        ))}
      </dl>

      <Cartao className="px-5 py-5 sm:px-6">
        <h2 className="text-[17px] font-semibold">Mês a mês</h2>
        {n.bruta === 0 && n.despesas === 0 && n.reembolsos === 0 ? (
          <p className="mt-2 text-secundario">
            Nada no período ainda. A receita aparece quando um pedido é confirmado; as despesas, quando você lança em{" "}
            <Link href="/admin/financeiro/despesas" className="font-medium text-foco">
              Despesas
            </Link>
            .
          </p>
        ) : (
          <div className="mt-4">
            <GraficoFinanceiro linhas={n.linhas} />
          </div>
        )}
      </Cartao>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
            Faturamento por curso
          </h2>
          {pagos.length === 0 ? (
            <p className="px-5 py-5 text-sm text-secundario sm:px-6">Nenhuma venda paga no período.</p>
          ) : (
            <ul className="divide-y divide-borda">
              {pagos.map((c) => (
                <li key={c.nome} className="flex items-baseline justify-between gap-3 px-5 py-3 sm:px-6">
                  <span>
                    {c.nome}{" "}
                    <span className="text-[13px] text-secundario">
                      · {c.vendas} {c.vendas === 1 ? "venda" : "vendas"}
                      {c.estornadas ? `, ${c.estornadas} ${c.estornadas === 1 ? "estornada" : "estornadas"}` : ""}
                    </span>
                  </span>
                  <span className="whitespace-nowrap font-medium">{reais(c.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
        <Cartao>
          <div className="flex items-baseline justify-between gap-3 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
            <h2 className="text-[17px] font-semibold">Despesas por categoria</h2>
            <Link href="/admin/financeiro/despesas" className="text-sm font-medium text-foco">
              Lançar despesa
            </Link>
          </div>
          {n.porCategoria.length === 0 ? (
            <p className="px-5 py-5 text-sm text-secundario sm:px-6">
              Nenhuma despesa no período. Lance hospedagem, marketing e outros gastos para ver o resultado operacional
              real. (As taxas do Mercado Pago já entram sozinhas: não lance de novo.)
            </p>
          ) : (
            <ul className="divide-y divide-borda">
              {n.porCategoria.map((c) => (
                <li key={c.categoria} className="flex items-baseline justify-between gap-3 px-5 py-3 sm:px-6">
                  <span>{c.categoria}</span>
                  <span className="whitespace-nowrap font-medium">{reais(c.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
    </div>
  );
}
