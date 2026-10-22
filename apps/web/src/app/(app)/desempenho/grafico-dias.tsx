"use client";

import { useState } from "react";

export type Dia = { dia: string; rotulo: string; respondidas: number; acertos: number };

/**
 * Questões respondidas por dia (uma série, uma cor). Passar o mouse ou tocar
 * numa barra (ou focar com o teclado) mostra o dia, o total e o aproveitamento.
 */
export function GraficoDias({ dias }: { dias: Dia[] }) {
  const [foco, setFoco] = useState<number | null>(null);
  const maximo = Math.max(1, ...dias.map((d) => d.respondidas));
  const marca = foco !== null ? dias[foco] : null;

  return (
    <div>
      <div className="flex h-5 items-baseline justify-between text-[13px]">
        <span className="text-secundario">Questões por dia, últimos {dias.length} dias</span>
        {marca ? (
          <span className="font-medium tabular-nums">
            {marca.rotulo}: {marca.respondidas} {marca.respondidas === 1 ? "questão" : "questões"}
            {marca.respondidas > 0 ? ` · ${Math.round((marca.acertos / marca.respondidas) * 100)}% de acerto` : ""}
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex h-40 items-end gap-[2px] border-b border-borda">
        {dias.map((d, i) => (
          // Botão por dia: mouse, toque e teclado mostram o mesmo detalhe.
          <button
            key={d.dia}
            type="button"
            aria-label={`${d.rotulo}: ${d.respondidas} ${d.respondidas === 1 ? "questão" : "questões"}${
              d.respondidas > 0 ? `, ${Math.round((d.acertos / d.respondidas) * 100)}% de acerto` : ""
            }`}
            onMouseEnter={() => setFoco(i)}
            onMouseLeave={() => setFoco(null)}
            onFocus={() => setFoco(i)}
            onBlur={() => setFoco(null)}
            onClick={() => setFoco(i)}
            // Área de toque da coluna inteira, maior que a barra.
            className="flex h-full flex-1 cursor-default items-end"
          >
            <span
              className={`block w-full rounded-t-[4px] transition-colors ${foco === i ? "bg-foco-escuro" : "bg-foco"}`}
              style={{ height: d.respondidas === 0 ? 0 : `max(2px, ${(d.respondidas / maximo) * 100}%)` }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-[12px] text-secundario">
        <span>{dias[0]?.rotulo}</span>
        <span>{dias.at(-1)?.rotulo}</span>
      </div>
    </div>
  );
}
