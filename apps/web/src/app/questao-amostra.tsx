"use client";

import { useState } from "react";

// Questão de EXEMPLO da página inicial: escrita para a demonstração, fica no código e
// corrige no navegador. Não é do banco e não tem nada a ver com a regra do gabarito
// (as questões reais continuam corrigidas só no servidor, por responderQuestao).
const QUESTAO = {
  enunciado: "Assinale a alternativa em que o acento grave indicativo de crase foi empregado corretamente.",
  alternativas: [
    { letra: "A", texto: "Entregou o relatório à ela antes do prazo." },
    { letra: "B", texto: "Fomos à Bahia nas férias de julho." },
    { letra: "C", texto: "Começou à chover logo depois do almoço." },
    { letra: "D", texto: "Ficaram frente à frente durante a reunião." },
    { letra: "E", texto: "Vendemos o carro à prazo." },
  ],
  correta: "B",
  comentario:
    "Há crase quando a preposição “a”, exigida por “ir”, encontra o artigo “a” de uma palavra feminina que o aceita: quem volta, volta da Bahia; logo, vai à Bahia. Nas outras não há crase: antes de pronome pessoal (ela), de verbo (chover), entre palavras repetidas (frente a frente) e antes de palavra masculina (prazo).",
};

export function QuestaoAmostra() {
  const [marcada, setMarcada] = useState<string | null>(null);
  const [respondida, setRespondida] = useState(false);
  const acertou = respondida && marcada === QUESTAO.correta;

  return (
    <section
      aria-labelledby="amostra-titulo"
      className="rounded-[22px_22px_22px_6px] bg-papel px-[clamp(20px,3.4vw,36px)] pt-6 pb-7 text-floresta shadow-[0_30px_80px_-30px_rgb(0_0_0/0.55)]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="amostra-titulo" className="font-interface text-[15px] font-semibold">
          Experimente uma questão
        </h2>
        <p className="font-interface text-[13px] text-apoio-estudo">Exemplo de Língua Portuguesa</p>
      </div>

      <p className="mt-4 font-editorial text-[clamp(18px,1.6vw,20px)] leading-[1.6]">{QUESTAO.enunciado}</p>

      <fieldset className="mt-4" disabled={respondida}>
        <legend className="sr-only">Alternativas</legend>
        <ul className="-mx-2 flex flex-col">
          {QUESTAO.alternativas.map((a) => {
            const escolhida = marcada === a.letra;
            const gabarito = respondida && a.letra === QUESTAO.correta;
            const errouAqui = respondida && escolhida && !gabarito;
            // A bolinha do cartão-resposta: vazia, "pega tinta" ao marcar, ✓ na certa, anel na errada.
            const bolinha = gabarito
              ? "border-acerto bg-acerto text-white"
              : errouAqui
                ? "border-correcao text-correcao"
                : respondida
                  ? "border-papel-borda text-apoio-estudo/70"
                  : escolhida
                    ? "pega-tinta border-foco bg-foco text-white"
                    : "border-apoio-estudo/55 text-apoio-estudo";
            return (
              <li key={a.letra}>
                <label className="flex cursor-pointer items-start gap-3.5 rounded-xl px-2 py-2 transition-colors hover:bg-papel-borda/50 has-focus-visible:outline-3 has-focus-visible:outline-esmeralda has-disabled:cursor-default has-disabled:hover:bg-transparent">
                  <input
                    type="radio"
                    name="questao-amostra"
                    value={a.letra}
                    checked={escolhida}
                    onChange={() => setMarcada(a.letra)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 font-interface text-[15px] font-semibold transition-colors ${bolinha}`}
                  >
                    {gabarito ? "✓" : a.letra}
                  </span>
                  <span
                    className={`pt-1.5 font-editorial text-[17px] leading-[1.5] ${
                      gabarito
                        ? "font-medium"
                        : errouAqui
                          ? "text-correcao line-through decoration-correcao/50"
                          : respondida
                            ? "text-apoio-estudo"
                            : ""
                    }`}
                  >
                    <span className="sr-only">{a.letra}) </span>
                    {a.texto}
                    {gabarito ? <span className="sr-only"> (gabarito)</span> : null}
                    {errouAqui ? <span className="sr-only"> (sua resposta)</span> : null}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>

      {respondida ? (
        <div className="sobe mt-5 border-t border-papel-borda pt-5">
          <p role="status" className="font-interface text-[17px] font-semibold">
            {acertou ? "Você acertou." : `Não foi dessa vez. Gabarito: ${QUESTAO.correta}.`}
          </p>
          <p className="mt-2 font-editorial text-[16px] leading-[1.65] text-floresta/90">{QUESTAO.comentario}</p>
          <button
            type="button"
            onClick={() => {
              setMarcada(null);
              setRespondida(false);
            }}
            className="mt-4 min-h-11 rounded-full px-3 font-interface text-[15px] font-semibold text-esmeralda hover:bg-esmeralda-claro"
          >
            Responder de novo
          </button>
        </div>
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            disabled={!marcada}
            onClick={() => setRespondida(true)}
            className="min-h-11 rounded-full bg-esmeralda px-6 font-interface text-[15px] font-semibold text-white transition hover:bg-esmeralda-escuro disabled:cursor-not-allowed disabled:opacity-45"
          >
            Responder
          </button>
          <p className="font-interface text-[14px] text-apoio-estudo">
            {marcada ? `Você marcou a ${marcada}.` : "Marque uma alternativa."}
          </p>
        </div>
      )}
    </section>
  );
}
