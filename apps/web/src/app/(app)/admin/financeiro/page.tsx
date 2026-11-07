import { formatarPreco } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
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
  const meses = mesesDoPeriodo(periodo);
  const n = await numerosFinanceiros(meses);
  // Curso grátis e cortesia não trazem receita: ficam fora da lista por curso.
  const pagos = n.porCurso.filter((c) => c.valor > 0);
  const margem = n.bruta > 0 ? Math.round((n.liquida / n.bruta) * 100) : null;

  const tiles = [
    { rotulo: "Receita bruta", valor: reais(n.bruta), apoio: "pedidos pagos no período" },
    { rotulo: "Despesas", valor: reais(n.despesas), apoio: "lançadas por você" },
    {
      rotulo: "Renda líquida",
      valor: reais(n.liquida),
      apoio: margem === null ? "receita − despesas" : `${margem}% da receita`,
      negativo: n.liquida < 0,
    },
    {
      rotulo: "A receber",
      valor: reais(n.pendente.valor),
      apoio: `${n.pendente.quantidade} ${n.pendente.quantidade === 1 ? "pedido aguardando" : "pedidos aguardando"} pagamento`,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <SubabasFinanceiro />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <CabecalhoSecao
          titulo="Financeiro"
          descricao="Receita dos cursos vendidos, despesas que você lança e o que sobra. A receita conta pela data do pagamento, no horário de Brasília."
        />
        <nav aria-label="Período" className="flex flex-wrap gap-1.5 text-sm">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <Link
              key={p}
              href={`/admin/financeiro?periodo=${p}`}
              aria-current={p === periodo ? "page" : undefined}
              className={`rounded-full border px-3 py-1 ${p === periodo ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
            >
              {PERIODOS[p]}
            </Link>
          ))}
        </nav>
      </div>

      <dl className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
        {tiles.map((t) => (
          <Cartao key={t.rotulo} className="px-5 py-4">
            <dt className="text-[13px] font-medium text-secundario">{t.rotulo}</dt>
            <dd className={`mt-1 text-[26px] font-semibold tracking-[-0.02em] ${t.negativo ? "text-erro" : ""}`}>
              {t.valor}
            </dd>
            <dd className="text-[12px] text-secundario">{t.apoio}</dd>
          </Cartao>
        ))}
      </dl>

      <Cartao className="px-5 py-5 sm:px-6">
        <h2 className="text-[17px] font-semibold">Mês a mês</h2>
        {n.bruta === 0 && n.despesas === 0 ? (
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

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Receita por curso</h2>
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
              Lançar despesa →
            </Link>
          </div>
          {n.porCategoria.length === 0 ? (
            <p className="px-5 py-5 text-sm text-secundario sm:px-6">
              Nenhuma despesa no período. Lance hospedagem, taxas, marketing e outros gastos para ver a renda líquida
              real.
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
