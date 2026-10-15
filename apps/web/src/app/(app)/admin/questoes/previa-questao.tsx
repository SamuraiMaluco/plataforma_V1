import { Cartao } from "@/components/ui";

type Props = {
  numero?: number;
  tipo: "MULTIPLA_ESCOLHA" | "CERTO_ERRADO";
  enunciado: string;
  comentario: string;
  alternativas: { letra: string; texto: string; correta: boolean }[];
  gabarito: "" | "C" | "E";
  disciplina?: string;
  assuntos: string[];
  prova?: string;
};

/**
 * A questão como o aluno vai ver depois de responder: mesmo visual da tela de
 * resolver (serifa no texto de prova, gabarito marcado, comentário embaixo).
 */
export function PreviaQuestao(p: Props) {
  const alternativas =
    p.tipo === "CERTO_ERRADO"
      ? [
          { letra: "C", texto: "Certo", correta: p.gabarito === "C" },
          { letra: "E", texto: "Errado", correta: p.gabarito === "E" },
        ]
      : p.alternativas;

  return (
    <Cartao className="p-5 sm:p-7">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-secundario">
        <span>
          <strong className="font-semibold text-tinta">{p.numero ? `Q ${p.numero}` : "Q nova"}</strong> ·{" "}
          {p.prova ?? "Inédita"}
        </span>
        <span>{[p.disciplina, ...p.assuntos].filter(Boolean).join(" › ") || "Sem disciplina"}</span>
      </div>

      <p className="mt-4 whitespace-pre-line font-serif text-[18px] leading-relaxed">
        {p.enunciado.trim() || <span className="text-secundario">O enunciado aparece aqui.</span>}
      </p>

      <ol className="mt-5 flex flex-col gap-2.5">
        {alternativas.map((a) => (
          <li
            key={a.letra}
            className={`flex items-start gap-3 rounded-[10px] border px-4 py-3 ${
              a.correta ? "border-acerto bg-acerto-claro" : "border-borda"
            }`}
          >
            <span
              className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                a.correta ? "border-acerto bg-acerto text-white" : "border-borda-forte"
              }`}
            >
              {a.letra}
            </span>
            <span className="flex-1 whitespace-pre-line pt-0.5 font-serif text-base leading-normal">
              {a.texto.trim() || <span className="text-secundario">—</span>}
            </span>
            {a.correta ? <span className="pt-1 text-[13px] font-semibold text-acerto">Gabarito</span> : null}
          </li>
        ))}
      </ol>

      <div className="mt-6 rounded-[10px] border border-borda bg-superficie px-5 py-4">
        <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">Comentário</p>
        <p className="mt-2 whitespace-pre-line font-serif text-base leading-relaxed">
          {p.comentario.trim() || <span className="text-secundario">Sem comentário ainda.</span>}
        </p>
      </div>
    </Cartao>
  );
}
