"use client";

import { useState, useTransition } from "react";
import { Aviso, Botao, Cartao } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { type Correcao, responderQuestao } from "./acoes";

export type QuestaoParaResolver = {
  id: string;
  numero: number;
  tipo: "MULTIPLA_ESCOLHA" | "CERTO_ERRADO";
  enunciado: string;
  origem: string;
  caminho: string;
  // Só letra e texto. Qual é a certa, o navegador só fica sabendo depois de responder.
  alternativas: { letra: string; texto: string }[];
};

type Resultado = Extract<Correcao, { ok: true }> & { escolhida: string };

/** A questão como o aluno resolve: escolhe, responde, vê a correção e o comentário. */
export function CartaoQuestao({ questao: q, historico }: { questao: QuestaoParaResolver; historico?: string }) {
  const pronto = usePronto();
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciar] = useTransition();
  const certoErrado = q.tipo === "CERTO_ERRADO";

  function responder() {
    if (!escolhida) {
      setErro(certoErrado ? "Marque Certo ou Errado." : "Escolha uma alternativa.");
      return;
    }
    setErro(null);
    iniciar(async () => {
      try {
        const r = await responderQuestao({ questaoId: q.id, letra: escolhida });
        if (!r.ok) setErro(r.mensagem);
        else setResultado({ ...r, escolhida });
      } catch {
        setErro("Sem conexão com o servidor. Sua escolha continua marcada; tente de novo.");
      }
    });
  }

  function deNovo() {
    setResultado(null);
    setEscolhida(null);
    setErro(null);
  }

  return (
    <Cartao className="p-5 sm:p-7">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-secundario">
        <span>
          <strong className="font-semibold text-tinta">Q {q.numero}</strong> · {q.origem}
        </span>
        <span>{q.caminho}</span>
      </div>

      <p className="mt-4 whitespace-pre-line font-serif text-[18px] leading-relaxed">{q.enunciado}</p>

      <fieldset className="mt-5" disabled={Boolean(resultado) || enviando}>
        <legend className="sr-only">{certoErrado ? "Julgue o item" : "Alternativas"}</legend>
        <div className={certoErrado ? "flex flex-wrap gap-2.5" : "flex flex-col gap-2.5"}>
          {q.alternativas.map((a) => {
            const marcada = escolhida === a.letra;
            const ehGabarito = resultado?.gabarito === a.letra;
            const errouAqui = resultado && marcada && !resultado.correta;
            const tom = ehGabarito
              ? "border-acerto bg-acerto-claro"
              : errouAqui
                ? "border-erro bg-erro-claro"
                : marcada
                  ? "border-foco bg-foco-claro"
                  : "border-borda hover:border-borda-forte";
            const bolinha = ehGabarito
              ? "border-acerto bg-acerto text-white"
              : errouAqui
                ? "border-erro bg-erro text-white"
                : marcada
                  ? "border-foco bg-foco text-white"
                  : "border-borda-forte";
            return (
              <label
                key={a.letra}
                className={`flex cursor-pointer items-start gap-3 rounded-[10px] border px-4 py-3 transition has-focus-visible:outline-2 has-focus-visible:outline-foco has-disabled:cursor-default ${tom} ${
                  certoErrado ? "min-w-36 flex-1 sm:flex-none" : ""
                }`}
              >
                <input
                  type="radio"
                  name={`resposta-${q.id}`}
                  value={a.letra}
                  checked={marcada}
                  onChange={() => setEscolhida(a.letra)}
                  className="sr-only"
                />
                {certoErrado ? null : (
                  <span
                    aria-hidden="true"
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${bolinha}`}
                  >
                    {a.letra}
                  </span>
                )}
                <span
                  className={`flex-1 whitespace-pre-line pt-0.5 leading-normal ${
                    certoErrado ? "font-semibold" : "font-serif text-base"
                  }`}
                >
                  {certoErrado ? null : <span className="sr-only">{a.letra}) </span>}
                  {a.texto}
                </span>
                {ehGabarito ? <span className="pt-1 text-[13px] font-semibold text-acerto">Gabarito</span> : null}
                {errouAqui ? <span className="pt-1 text-[13px] font-semibold text-erro">Sua resposta</span> : null}
              </label>
            );
          })}
        </div>
      </fieldset>

      {erro ? (
        <div className="mt-4">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      ) : null}

      {resultado ? (
        <div className="mt-6 flex flex-col gap-4">
          <p role="status" className={`text-[17px] font-semibold ${resultado.correta ? "text-acerto" : "text-erro"}`}>
            {resultado.correta
              ? "Você acertou."
              : `Você errou. Gabarito: ${certoErrado ? (resultado.gabarito === "C" ? "Certo" : "Errado") : resultado.gabarito}.`}
          </p>
          <div className="rounded-[10px] border border-borda bg-superficie px-5 py-4">
            <p className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">Comentário</p>
            <p className="mt-2 whitespace-pre-line font-serif text-base leading-relaxed">
              {resultado.comentario || "Esta questão ainda não tem comentário."}
            </p>
          </div>
          <div>
            <Botao type="button" variante="secundario" onClick={deNovo}>
              Responder de novo
            </Botao>
          </div>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <Botao type="button" onClick={responder} disabled={!pronto || enviando}>
            {enviando ? "Corrigindo…" : "Responder"}
          </Botao>
          {historico ? <p className="text-sm text-secundario">{historico}</p> : null}
        </div>
      )}
    </Cartao>
  );
}
