"use client";

import type { Route } from "next";
import { useState, useTransition } from "react";
import { Aviso, Botao, BotaoLink, Cartao } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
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
export function CartaoQuestao({
  questao: q,
  historico,
  proxima,
}: {
  questao: QuestaoParaResolver;
  historico?: string;
  /** Link da próxima questão destes filtros, para seguir depois da correção. */
  proxima?: Route;
}) {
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
      } catch (falha) {
        setErro(mensagemDeErro(falha, "Sua escolha continua marcada; tente de novo."));
      }
    });
  }

  function deNovo() {
    setResultado(null);
    setEscolhida(null);
    setErro(null);
  }

  return (
    <Cartao className="px-[clamp(18px,4vw,44px)] pt-7 pb-8">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-secundario">
        <span>
          <strong className="font-semibold text-tinta">Questão {q.numero}</strong>, {q.origem}
        </span>
        <span>{q.caminho}</span>
      </div>

      <p className="mt-4 max-w-[68ch] whitespace-pre-line font-serif text-[clamp(18px,2.2vw,21px)] leading-[1.6] tracking-[-0.003em]">
        {q.enunciado}
      </p>

      <fieldset className="mt-7" disabled={Boolean(resultado) || enviando}>
        <legend className="sr-only">{certoErrado ? "Julgue o item" : "Alternativas"}</legend>
        <div className={certoErrado ? "flex flex-wrap gap-3" : "-mx-2 flex flex-col gap-1 sm:-mx-4"}>
          {q.alternativas.map((a) => {
            const marcada = escolhida === a.letra;
            const ehGabarito = resultado?.gabarito === a.letra;
            const errouAqui = Boolean(resultado && marcada && !resultado.correta);
            // A bolinha da letra: vazia, "pega tinta" ao marcar, verde com ✓ na
            // certa, anel vermelho na errada. A cor nunca é a única pista.
            const bolinha = ehGabarito
              ? "border-acerto bg-acerto text-white"
              : errouAqui
                ? "border-erro bg-cartao text-erro"
                : resultado
                  ? "border-borda-forte/70 text-[#9aa6bf]"
                  : marcada
                    ? "pega-tinta border-foco bg-foco text-white"
                    : "border-[#9aa6bf] text-apoio";
            const texto = ehGabarito
              ? "font-medium text-[#0f4d33]"
              : errouAqui
                ? "text-[#7a2416] line-through decoration-erro/50"
                : resultado
                  ? "text-[#7c879a]"
                  : "";
            if (certoErrado) {
              const tom = ehGabarito
                ? "border-acerto bg-acerto text-white"
                : errouAqui
                  ? "border-erro text-erro"
                  : marcada
                    ? "pega-tinta border-foco bg-foco text-white"
                    : "border-borda-forte hover:border-tinta";
              return (
                <label
                  key={a.letra}
                  className={`flex min-h-13 min-w-36 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border-2 px-6 font-semibold transition has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-foco has-disabled:cursor-default sm:flex-none ${tom}`}
                >
                  <input
                    type="radio"
                    name={`resposta-${q.id}`}
                    value={a.letra}
                    checked={marcada}
                    onChange={() => setEscolhida(a.letra)}
                    className="sr-only"
                  />
                  {ehGabarito ? <span aria-hidden="true">✓</span> : null}
                  <span className={errouAqui ? "line-through" : ""}>{a.texto}</span>
                  {ehGabarito ? <span className="sr-only">(gabarito)</span> : null}
                  {errouAqui ? <span className="sr-only">(sua resposta)</span> : null}
                </label>
              );
            }
            return (
              <label
                key={a.letra}
                className="flex cursor-pointer items-start gap-4 rounded-2xl px-2 py-3 transition-colors hover:bg-[#eef1f7] has-focus-visible:outline-3 has-focus-visible:outline-foco has-disabled:cursor-default has-disabled:hover:bg-transparent sm:gap-[18px] sm:px-4"
              >
                <input
                  type="radio"
                  name={`resposta-${q.id}`}
                  value={a.letra}
                  checked={marcada}
                  onChange={() => setEscolhida(a.letra)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex size-10 shrink-0 items-center justify-center rounded-full border-2 text-base font-semibold transition-colors ${bolinha}`}
                >
                  {ehGabarito ? "✓" : a.letra}
                </span>
                <span className={`flex-1 whitespace-pre-line pt-[7px] font-serif text-[18px] leading-[1.55] ${texto}`}>
                  <span className="sr-only">{a.letra}) </span>
                  {a.texto}
                  {ehGabarito ? (
                    <span className="ml-2 align-middle font-sans text-[13px] font-semibold text-acerto no-underline">
                      Gabarito
                    </span>
                  ) : null}
                  {errouAqui ? (
                    <span className="ml-2 inline-block align-middle font-sans text-[13px] font-semibold text-erro">
                      Sua resposta
                    </span>
                  ) : null}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {erro ? (
        <div className="mt-5">
          <Aviso tipo="erro">{erro}</Aviso>
        </div>
      ) : null}

      {resultado ? (
        <section className="sobe mt-9 flex flex-col gap-5" aria-label="Correção">
          <div className="flex items-center gap-4">
            <span
              aria-hidden="true"
              className={`flex size-[52px] shrink-0 items-center justify-center rounded-full text-2xl font-bold ${
                resultado.correta ? "bg-acerto text-white" : "border-[2.5px] border-erro text-erro"
              }`}
            >
              {resultado.correta ? "✓" : "✕"}
            </span>
            <span>
              <span role="status" className="block text-[22px] font-bold tracking-[-0.02em]">
                {resultado.correta
                  ? "Você acertou."
                  : `Você errou. Gabarito: ${certoErrado ? (resultado.gabarito === "C" ? "Certo" : "Errado") : resultado.gabarito}.`}
              </span>
              {resultado.correta ? null : (
                <span className="block text-[15px] text-apoio">
                  Você marcou{" "}
                  {certoErrado ? (resultado.escolhida === "C" ? "Certo" : "Errado") : `a ${resultado.escolhida}`}.
                </span>
              )}
            </span>
          </div>
          <div className="rounded-[22px] bg-superficie px-[clamp(18px,3vw,30px)] py-6">
            <h2 className="text-sm font-semibold text-secundario">Comentário</h2>
            <p className="mt-3 max-w-[68ch] whitespace-pre-line font-serif text-[18px] leading-[1.65]">
              {resultado.comentario || "Esta questão ainda não tem comentário."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            {proxima ? (
              <BotaoLink href={proxima} className="min-h-[52px] px-8 text-base">
                Próxima questão
              </BotaoLink>
            ) : null}
            <Botao type="button" variante={proxima ? "texto" : "secundario"} onClick={deNovo}>
              Responder de novo
            </Botao>
          </div>
        </section>
      ) : (
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
          <Botao
            type="button"
            onClick={responder}
            disabled={!pronto || enviando}
            className="min-h-[52px] px-8 text-base"
          >
            {enviando ? "Corrigindo…" : "Responder"}
          </Botao>
          <p className="text-sm text-secundario">
            {escolhida && !certoErrado
              ? `Você marcou a ${escolhida}. Pode trocar antes de responder.`
              : (historico ?? (certoErrado ? "Julgue o item." : "Marque uma alternativa."))}
          </p>
        </div>
      )}
    </Cartao>
  );
}
