// Ilustrações da seção "Como é estudar": esquemas da interface real, sem números
// de resultado nem dados inventados (vieram da página inicial original).

// Vinhetas: esquemas da interface real (sem números de resultado nem dados inventados).
export function VinhetaAula() {
  return (
    <div className="flex w-[78%] gap-3">
      <div className="flex aspect-video flex-[1.6] items-center justify-center rounded-lg bg-floresta">
        <span className="ml-1 size-0 border-y-[9px] border-l-[15px] border-y-transparent border-l-dourado" />
      </div>
      <div className="flex flex-1 flex-col gap-2 rounded-lg bg-papel p-3">
        <span className="h-2 w-3/4 rounded bg-floresta/70" />
        <span className="h-1.5 w-full rounded bg-floresta/20" />
        <span className="h-1.5 w-5/6 rounded bg-floresta/20" />
        <span className="h-1.5 w-2/3 rounded bg-dourado/70" />
        <span className="h-1.5 w-4/5 rounded bg-floresta/20" />
      </div>
    </div>
  );
}

export function VinhetaQuestao() {
  return (
    <div className="flex flex-col gap-2.5">
      {["A", "B", "C", "D"].map((l) => (
        <div key={l} className="flex items-center gap-3">
          <span
            className={`flex size-7 items-center justify-center rounded-full border-2 text-[12px] font-semibold ${
              l === "B"
                ? "border-esmeralda bg-esmeralda text-white"
                : l === "C"
                  ? "border-correcao text-correcao"
                  : "border-apoio-estudo/40 text-apoio-estudo"
            }`}
          >
            {l === "B" ? "✓" : l}
          </span>
          <span className={`h-1.5 rounded ${l === "C" ? "w-36 bg-correcao/35" : "w-44 bg-floresta/20"}`} />
        </div>
      ))}
    </div>
  );
}

export function VinhetaSimulado() {
  const casas = Array.from({ length: 20 }, (_, i) => i);
  return (
    <div className="flex items-center gap-7">
      <div className="grid grid-cols-5 gap-2">
        {casas.map((i) => (
          <span
            key={i}
            className={`size-5 rounded-full ${i < 13 ? "bg-floresta" : "border-[1.5px] border-dashed border-apoio-estudo/50"}`}
          />
        ))}
      </div>
      <div className="flex size-20 items-center justify-center rounded-full border-[5px] border-papel-borda border-t-esmeralda border-r-esmeralda">
        <span className="h-6 w-0.5 origin-bottom -translate-y-2 rotate-45 rounded bg-floresta" />
      </div>
    </div>
  );
}

export function VinhetaDesempenho() {
  const linhas = [0.86, 0.62, 0.41, 0.74];
  return (
    <div className="flex w-[70%] flex-col gap-3">
      {linhas.map((f, i) => (
        <div key={f} className="flex items-center gap-3">
          <span className="h-1.5 w-16 rounded bg-floresta/25" />
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-papel">
            <span
              className={`block h-full rounded-full ${i === 2 ? "bg-dourado" : "bg-esmeralda"}`}
              style={{ width: `${f * 100}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}
