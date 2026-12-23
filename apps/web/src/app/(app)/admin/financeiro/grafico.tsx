"use client";

import { formatarPreco, type LinhaMes, rotuloMes } from "@app/validators";
import { useState } from "react";

// Cores conferidas com o validador da skill de gráficos (claro, fundo branco):
// verde e roxo passam em todas as checagens (daltonismo ΔE 18, contraste >= 3:1).
// O verde e o roxo da marca são acinzentados demais para série (abaixo do piso de
// croma), por isso estes tons mais vivos da mesma família. O resultado é uma
// linha na cor do texto: diferente pela forma, não pela cor.
const COR = { liquida: "#168f62", despesas: "#8a55c9", resultado: "var(--color-tinta)" } as const;

const reais = (c: number) => (c === 0 ? "R$ 0,00" : formatarPreco(Math.abs(c)).replace(/^/, c < 0 ? "− " : ""));

/**
 * Receita líquida e despesas (colunas) e resultado operacional (linha), mês a mês,
 * num eixo só (tudo em reais). Passar o mouse, tocar ou focar uma coluna mostra o mês.
 */
export function GraficoFinanceiro({ linhas }: { linhas: LinhaMes[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const maximo = Math.max(1, ...linhas.flatMap((l) => [l.liquida, l.despesas, l.resultado]));
  const minimo = Math.min(0, ...linhas.flatMap((l) => [l.liquida, l.resultado]));
  const faixa = maximo - minimo;
  // Altura (em %) de um valor a partir do fundo do gráfico.
  const y = (v: number) => ((v - minimo) / faixa) * 100;
  const zero = y(0);
  const n = linhas.length;
  const x = (i: number) => ((i + 0.5) / n) * 100;
  const marca = foco !== null ? linhas[foco] : null;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[13px]">
        <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-secundario">
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: COR.liquida }} /> Receita líquida
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: COR.despesas }} /> Despesas
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 rounded" style={{ background: COR.resultado }} /> Resultado operacional
          </li>
        </ul>
        <p className="min-h-5 font-medium" aria-live="polite">
          {marca
            ? `${rotuloMes(marca.mes)}: líquida ${reais(marca.liquida)}, despesas ${reais(marca.despesas)}, resultado ${reais(marca.resultado)}`
            : null}
        </p>
      </div>

      <div className="mt-3 flex gap-2">
        {/* Eixo: só os valores de referência, discretos. */}
        <div aria-hidden="true" className="relative h-56 w-16 shrink-0 text-right text-[11px] text-secundario">
          <span className="absolute right-0 top-0 -translate-y-1/2">{reais(maximo)}</span>
          <span className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - zero}%` }}>
            R$ 0
          </span>
          {minimo < 0 ? <span className="absolute right-0 bottom-0 translate-y-1/2">{reais(minimo)}</span> : null}
        </div>
        <div className="relative h-56 flex-1">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 border-t border-dashed border-borda" />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 border-t border-borda-forte"
            style={{ top: `${100 - zero}%` }}
          />
          <div className="absolute inset-0 flex">
            {linhas.map((l, i) => (
              // Coluna inteira é a área de toque (maior que as barras).
              <button
                key={l.mes}
                type="button"
                aria-label={`${rotuloMes(l.mes)}: receita líquida ${reais(l.liquida)}, despesas ${reais(l.despesas)}, resultado operacional ${reais(l.resultado)}`}
                onMouseEnter={() => setFoco(i)}
                onMouseLeave={() => setFoco(null)}
                onFocus={() => setFoco(i)}
                onBlur={() => setFoco(null)}
                onClick={() => setFoco(i)}
                className={`relative h-full flex-1 cursor-default rounded-sm ${foco === i ? "bg-superficie" : ""}`}
              >
                <span
                  className="absolute inset-x-0 flex justify-center gap-[2px]"
                  style={{ bottom: `${zero}%`, top: 0 }}
                >
                  {(["liquida", "despesas"] as const).map((k) => (
                    <span key={k} className="relative h-full w-[34%] max-w-6">
                      <span
                        className="absolute inset-x-0 bottom-0 rounded-t-[4px]"
                        style={{
                          background: COR[k],
                          // O contêiner vai do zero ao máximo: a barra é a fração do máximo.
                          // Negativo (mês só com reembolso) não sobe: fica no zero; a tabela mostra o valor.
                          height: l[k] <= 0 ? 0 : `max(2px, ${(l[k] / maximo) * 100}%)`,
                        }}
                      />
                    </span>
                  ))}
                </span>
              </button>
            ))}
          </div>
          {/* Linha do resultado por cima das colunas (não intercepta o mouse). */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <polyline
              points={linhas.map((l, i) => `${x(i)},${100 - y(l.resultado)}`).join(" ")}
              fill="none"
              stroke={COR.resultado}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          </svg>
          {linhas.map((l, i) => (
            <span
              key={l.mes}
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-2 ring-white"
              style={{ left: `${x(i)}%`, bottom: `${y(l.resultado)}%`, background: COR.resultado }}
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-2 text-[11px] text-secundario">
        <span className="w-16 shrink-0" />
        <div className="flex flex-1">
          {linhas.map((l, i) => (
            <span key={l.mes} className="flex-1 text-center">
              {/* Com muitos meses: no celular, um a cada três; no computador, um sim, um não. */}
              {n <= 6 || i % 3 === 0 || i === n - 1 ? (
                rotuloMes(l.mes)
              ) : n <= 8 || i % 2 === 0 ? (
                <span className="hidden sm:inline">{rotuloMes(l.mes)}</span>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-foco">Ver em tabela</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left">
            <thead className="text-[12px] text-secundario">
              <tr>
                <th className="py-1.5 font-medium">Mês</th>
                <th className="py-1.5 text-right font-medium">Bruto</th>
                <th className="py-1.5 text-right font-medium">Taxas</th>
                <th className="py-1.5 text-right font-medium">Reembolsos</th>
                <th className="py-1.5 text-right font-medium">Receita líquida</th>
                <th className="py-1.5 text-right font-medium">Despesas</th>
                <th className="py-1.5 text-right font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {linhas.map((l) => (
                <tr key={l.mes}>
                  <td className="py-1.5">{rotuloMes(l.mes)}</td>
                  <td className="py-1.5 text-right">{reais(l.bruta)}</td>
                  <td className="py-1.5 text-right">{reais(l.taxas)}</td>
                  <td className="py-1.5 text-right">{reais(l.reembolsos)}</td>
                  <td className="py-1.5 text-right">{reais(l.liquida)}</td>
                  <td className="py-1.5 text-right">{reais(l.despesas)}</td>
                  <td className={`py-1.5 text-right font-medium ${l.resultado < 0 ? "text-erro" : ""}`}>
                    {reais(l.resultado)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
