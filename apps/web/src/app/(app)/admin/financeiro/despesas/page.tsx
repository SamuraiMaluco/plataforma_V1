import { prisma } from "@app/db";
import { diaEmSaoPaulo, formatarPreco } from "@app/validators";
import type { Metadata } from "next";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { SubabasFinanceiro } from "../../abas-admin";
import { AcoesDespesa, FormDespesa } from "./controles";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Despesas" };

const data = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "UTC" });

export default async function PaginaDespesas() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const hoje = diaEmSaoPaulo(new Date());
  const hojeData = new Date(`${hoje}T00:00:00Z`);
  const despesas = await prisma.despesa.findMany({
    orderBy: [{ data: "desc" }, { criadaEm: "desc" }],
    take: 300,
    select: { id: true, descricao: true, categoria: true, valorCentavos: true, data: true, mensal: true, ate: true },
  });
  const mensaisAtivas = despesas.filter((d) => d.mensal && d.data <= hojeData && (!d.ate || d.ate >= hojeData));
  const porMes = mensaisAtivas.reduce((t, d) => t + d.valorCentavos, 0);

  return (
    <div className="flex flex-col gap-6">
      <SubabasFinanceiro />
      <CabecalhoSecao
        titulo="Despesas"
        descricao="Lance o que o projeto gasta para ver a renda líquida (receita bruta − despesas). Avulsa conta no mês dela; mensal conta todo mês até você encerrar."
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Cartao>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
            <h2 className="text-[17px] font-semibold">Lançadas</h2>
            {porMes > 0 ? (
              <span className="text-sm text-secundario">
                Fixas por mês hoje: <strong className="font-semibold text-tinta">{formatarPreco(porMes)}</strong>
              </span>
            ) : null}
          </div>
          {despesas.length === 0 ? (
            <EstadoVazio titulo="Nenhuma despesa lançada">
              Comece pelas fixas: hospedagem do site, domínio, ferramentas, taxas do pagamento.
            </EstadoVazio>
          ) : (
            <ul className="divide-y divide-borda">
              {despesas.map((d) => {
                const ativa = d.mensal && (!d.ate || d.ate >= hojeData);
                return (
                  <li key={d.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-x-2.5">
                        <span className="font-medium">{d.descricao}</span>
                        {d.mensal ? (
                          // Encerrada = tem data de fim; ainda conta até o mês do fim, inclusive.
                          <Selo tom="neutro">
                            {d.ate ? (ativa ? "Mensal encerrada (conta até este mês)" : "Mensal encerrada") : "Mensal"}
                          </Selo>
                        ) : null}
                      </p>
                      <p className="text-[13px] text-secundario">
                        {d.categoria} ·{" "}
                        {d.mensal
                          ? `desde ${data.format(d.data)}${d.ate ? ` até ${data.format(d.ate)}` : ""}`
                          : data.format(d.data)}
                      </p>
                    </div>
                    <span className="font-semibold">
                      {formatarPreco(d.valorCentavos)}
                      {d.mensal ? <span className="font-normal text-secundario">/mês</span> : null}
                    </span>
                    <AcoesDespesa id={d.id} descricao={d.descricao} podeEncerrar={d.mensal && !d.ate} />
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>

        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Lançar despesa</h2>
          <FormDespesa hoje={hoje} />
        </Cartao>
      </div>
    </div>
  );
}
