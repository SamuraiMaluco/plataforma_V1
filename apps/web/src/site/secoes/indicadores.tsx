import type { Secao } from "@app/validators";
import { AvisoPrevia, type Contexto, classeCartao, cores, TituloSecao, type Tom } from "../base";
import { Contador } from "../interativos";
import { Moldura } from "../moldura";

// Indicadores: só os números que o admin cadastrou, sempre com período e fonte
// (a validação do servidor exige os dois). Sem números, a seção não aparece.

const formatar = (valor: number, unidade: "numero" | "percentual") =>
  `${valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${unidade === "percentual" ? "%" : ""}`;

export function Indicadores({ secao, ctx, tom }: { secao: Secao<"indicadores">; ctx: Contexto; tom: Tom }) {
  const c = secao.config;
  const itens = c.itens.filter((i): i is typeof i & { valor: number } => i.valor !== null);
  const serie = c.serie.filter((s): s is typeof s & { valor: number } => s.valor !== null);
  const usaSerie = c.layout === "evolucao";
  const vazio = usaSerie ? serie.length === 0 : itens.length === 0;
  if (vazio || !c.fonte || !c.periodo) {
    return (
      <AvisoPrevia ctx={ctx}>
        “{c.titulo || "Indicadores"}” não aparece no site: cadastre números reais
        {usaSerie ? " na evolução" : ""}, com período e origem dos dados.
      </AvisoPrevia>
    );
  }
  const tituloId = `t-${secao.id}`;
  const cor = cores[tom];
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? tituloId : undefined} rotulo="Indicadores">
      {c.titulo ? (
        <TituloSecao tom={tom} id={tituloId}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.descricao ? <p className={`mt-3 max-w-[60ch] whitespace-pre-line ${cor.apoio}`}>{c.descricao}</p> : null}
      <div className="mt-10">
        {usaSerie ? (
          <Evolucao serie={serie} tom={tom} titulo={c.titulo || "Evolução"} />
        ) : c.layout === "barras" ? (
          <Barras itens={itens} tom={tom} />
        ) : (
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-5 min-[480px]:grid-cols-2 lg:grid-cols-4">
            {itens.map((i, n) => {
              const texto = formatar(i.valor, i.unidade);
              return (
                // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
                <li key={n} className={`min-w-0 p-6 ${classeCartao(ctx.tema, tom, secao.aparencia.fundo)}`}>
                  <p className={`font-editorial text-[clamp(36px,4vw,48px)] font-semibold leading-none ${cor.titulo}`}>
                    <span className="sr-only">{texto}</span>
                    <span aria-hidden="true">
                      <Contador valor={i.valor} texto={texto} animar={c.animar && ctx.tema.animacoes} />
                    </span>
                  </p>
                  <p className="mt-3 font-semibold [overflow-wrap:anywhere]">{i.rotulo}</p>
                  {i.detalhe ? <p className={`mt-1 text-[14px] ${cor.apoio}`}>{i.detalhe}</p> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className={`mt-8 max-w-[72ch] border-t pt-4 text-[14px] ${cor.borda} ${cor.apoio}`}>
        <p>
          <span className="font-semibold">Período:</span> {c.periodo}
        </p>
        <p className="mt-1 whitespace-pre-line">
          <span className="font-semibold">Origem dos dados:</span> {c.fonte}
        </p>
      </div>
    </Moldura>
  );
}

/** Barras horizontais: percentuais sobre 100%; números sobre o maior valor. */
function Barras({
  itens,
  tom,
}: {
  itens: { rotulo: string; valor: number; unidade: "numero" | "percentual"; detalhe: string }[];
  tom: Tom;
}) {
  const maior = Math.max(...itens.filter((i) => i.unidade === "numero").map((i) => i.valor), 1);
  const cor = cores[tom];
  const trilho = tom === "claro" ? "bg-papel-borda/60" : "bg-white/15";
  const barra = tom === "claro" ? "bg-esmeralda" : tom === "escuro" ? "bg-dourado" : "bg-white";
  return (
    <ul className="grid max-w-3xl gap-5">
      {itens.map((i, n) => {
        const fracao = i.unidade === "percentual" ? Math.min(i.valor, 100) / 100 : i.valor / maior;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
          <li key={n} className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span className="font-semibold [overflow-wrap:anywhere]">{i.rotulo}</span>
              <span className={`font-editorial text-[22px] font-semibold tabular-nums ${cor.titulo}`}>
                {formatar(i.valor, i.unidade)}
              </span>
            </div>
            <div aria-hidden="true" className={`mt-2 h-3 overflow-hidden rounded-full ${trilho}`}>
              <div className={`h-full rounded-full ${barra}`} style={{ width: `${Math.max(fracao * 100, 1)}%` }} />
            </div>
            {i.detalhe ? <p className={`mt-1 text-[14px] ${cor.apoio}`}>{i.detalhe}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

/** Colunas por período (uma série, um tom), com o valor escrito em cada uma e a tabela para leitores de tela. */
function Evolucao({ serie, tom, titulo }: { serie: { periodo: string; valor: number }[]; tom: Tom; titulo: string }) {
  const maior = Math.max(...serie.map((s) => s.valor), 1);
  const cor = cores[tom];
  const barra = tom === "claro" ? "bg-esmeralda" : tom === "escuro" ? "bg-dourado" : "bg-white";
  const base = tom === "claro" ? "border-papel-borda" : "border-white/25";
  return (
    <figure className="min-w-0">
      <div aria-hidden="true" className={`flex h-56 items-end gap-[clamp(6px,2vw,20px)] border-b ${base}`}>
        {serie.map((s, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
          <div key={n} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <span className={`mb-1.5 text-[13px] font-semibold tabular-nums ${cor.titulo}`}>
              {s.valor.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}
            </span>
            <div
              className={`w-full max-w-16 rounded-t-[4px] ${barra}`}
              style={{ height: `${Math.max((s.valor / maior) * 85, 1)}%` }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-[clamp(6px,2vw,20px)]">
        {serie.map((s, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
          <span key={n} className={`min-w-0 flex-1 text-center text-[13px] [overflow-wrap:anywhere] ${cor.apoio}`}>
            {s.periodo}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">Período</th>
            <th scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {serie.map((s, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
            <tr key={n}>
              <th scope="row">{s.periodo}</th>
              <td>{s.valor.toLocaleString("pt-BR")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
