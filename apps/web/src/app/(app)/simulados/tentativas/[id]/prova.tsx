"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Aviso, Botao, Cartao } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { finalizarTentativa, salvarRespostaSimulado } from "../../acoes";

export type QuestaoDaProva = {
  id: string;
  tipo: "MULTIPLA_ESCOLHA" | "CERTO_ERRADO";
  disciplina: string;
  enunciado: string;
  // Só letra e texto: a correção acontece no servidor, ao finalizar.
  alternativas: { letra: string; texto: string }[];
};

export function Prova({
  tentativaId,
  titulo,
  prazo,
  questoes,
  respostasIniciais,
}: {
  tentativaId: string;
  titulo: string;
  /** ISO da hora limite (do servidor), ou null sem tempo. */
  prazo: string | null;
  questoes: QuestaoDaProva[];
  respostasIniciais: Record<string, string>;
}) {
  const router = useRouter();
  const pronto = usePronto();
  const [respostas, setRespostas] = useState<Record<string, string>>(respostasIniciais);
  const [salvando, setSalvando] = useState<Record<string, boolean>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [finalizando, iniciarFinalizar] = useTransition();
  const finalizouRef = useRef(false);

  const respondidas = questoes.filter((q) => respostas[q.id]).length;

  const finalizar = useCallback(
    (automatico: boolean) => {
      if (finalizouRef.current) return;
      finalizouRef.current = true;
      setErro(null);
      iniciarFinalizar(async () => {
        try {
          const r = await finalizarTentativa(tentativaId);
          if (!r.ok) {
            finalizouRef.current = false;
            setErro(r.mensagem ?? "Não foi possível finalizar. Tente de novo.");
            return;
          }
          router.refresh();
          // O resultado começa pelo resumo: volta ao topo.
          window.scrollTo({ top: 0 });
        } catch (falha) {
          finalizouRef.current = false;
          setErro(
            automatico
              ? "O tempo acabou, mas não conseguimos falar com o servidor. Suas respostas salvas estão garantidas; recarregue a página."
              : mensagemDeErro(falha),
          );
        }
      });
    },
    [router, tentativaId],
  );

  async function marcar(questaoId: string, letra: string | null) {
    const anterior = respostas[questaoId];
    // Otimista: a marcação aparece na hora; se o servidor recusar, volta.
    setRespostas((r) => {
      const novo = { ...r };
      if (letra) novo[questaoId] = letra;
      else delete novo[questaoId];
      return novo;
    });
    setSalvando((s) => ({ ...s, [questaoId]: true }));
    setErro(null);
    try {
      const r = await salvarRespostaSimulado(tentativaId, questaoId, letra);
      if (!r.ok) {
        setRespostas((atual) => {
          const novo = { ...atual };
          if (anterior) novo[questaoId] = anterior;
          else delete novo[questaoId];
          return novo;
        });
        setErro(r.mensagem);
        if (r.encerrada) router.refresh();
      }
    } catch (falha) {
      setRespostas((atual) => {
        const novo = { ...atual };
        if (anterior) novo[questaoId] = anterior;
        else delete novo[questaoId];
        return novo;
      });
      setErro(mensagemDeErro(falha, "A última marcação não foi salva: marque de novo."));
    } finally {
      setSalvando((s) => ({ ...s, [questaoId]: false }));
    }
  }

  function pedirFinalizar() {
    const emBranco = questoes.length - respondidas;
    const texto =
      emBranco > 0
        ? `Você deixou ${emBranco} ${emBranco === 1 ? "questão" : "questões"} em branco. Finalizar mesmo assim?`
        : "Finalizar o simulado e ver o resultado?";
    if (window.confirm(texto)) finalizar(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="sticky top-3 z-10 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-cartao border border-borda bg-cartao/95 px-5 py-3 shadow-cartao backdrop-blur">
        <p className="min-w-0 flex-1 truncate font-semibold">{titulo}</p>
        {prazo ? <Relogio prazo={prazo} aoAcabar={() => finalizar(true)} /> : null}
        <p className="text-sm tabular-nums text-secundario">
          {respondidas} de {questoes.length} respondidas
        </p>
        <Botao type="button" variante="secundario" onClick={pedirFinalizar} disabled={!pronto || finalizando}>
          {finalizando ? "Finalizando…" : "Finalizar"}
        </Botao>
      </div>

      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}

      <nav aria-label="Mapa das questões">
        <ol className="flex flex-wrap gap-1.5">
          {questoes.map((q, i) => (
            <li key={q.id}>
              <a
                href={`#questao-${i + 1}`}
                aria-label={`Questão ${i + 1}${respostas[q.id] ? ", respondida" : ", em branco"}`}
                className={`flex size-9 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums ${
                  respostas[q.id]
                    ? "border-foco bg-foco text-white"
                    : "border-borda-forte bg-cartao text-secundario hover:text-tinta"
                }`}
              >
                {i + 1}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <ol className="flex flex-col gap-5">
        {questoes.map((q, i) => {
          const certoErrado = q.tipo === "CERTO_ERRADO";
          const marcada = respostas[q.id];
          return (
            <li key={q.id} id={`questao-${i + 1}`} className="scroll-mt-24">
              <Cartao className="p-5 sm:p-7">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-secundario">
                  <span>
                    <strong className="font-semibold text-tinta">Questão {i + 1}</strong> · {q.disciplina}
                  </span>
                  <span aria-live="polite">{salvando[q.id] ? "Salvando…" : marcada ? "Salva" : ""}</span>
                </div>
                <p className="mt-4 whitespace-pre-line font-serif text-[18px] leading-relaxed">{q.enunciado}</p>
                <fieldset className="mt-5" disabled={finalizando}>
                  <legend className="sr-only">Resposta da questão {i + 1}</legend>
                  <div className={certoErrado ? "flex flex-wrap gap-2.5" : "flex flex-col gap-2.5"}>
                    {q.alternativas.map((a) => {
                      const escolhida = marcada === a.letra;
                      return (
                        <label
                          key={a.letra}
                          className={`flex cursor-pointer items-start gap-3 rounded-[10px] border px-4 py-3 transition has-focus-visible:outline-2 has-focus-visible:outline-foco ${
                            escolhida ? "border-foco bg-foco-claro" : "border-borda hover:border-borda-forte"
                          } ${certoErrado ? "min-w-36 flex-1 sm:flex-none" : ""}`}
                        >
                          <input
                            type="radio"
                            name={`resposta-${q.id}`}
                            value={a.letra}
                            checked={escolhida}
                            onChange={() => marcar(q.id, a.letra)}
                            className="sr-only"
                          />
                          {certoErrado ? null : (
                            <span
                              aria-hidden="true"
                              className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                                escolhida ? "border-foco bg-foco text-white" : "border-borda-forte"
                              }`}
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
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                {marcada ? (
                  <button
                    type="button"
                    onClick={() => marcar(q.id, null)}
                    disabled={finalizando}
                    className="mt-3 min-h-9 rounded-lg px-2 text-sm font-medium text-secundario hover:text-tinta"
                  >
                    Deixar em branco
                  </button>
                ) : null}
              </Cartao>
            </li>
          );
        })}
      </ol>

      <div className="flex justify-end">
        <Botao type="button" onClick={pedirFinalizar} disabled={!pronto || finalizando}>
          {finalizando ? "Finalizando…" : "Finalizar e ver resultado"}
        </Botao>
      </div>
    </div>
  );
}

/** Contagem regressiva até o prazo do servidor. Chegou a zero: finaliza sozinho. */
function Relogio({ prazo, aoAcabar }: { prazo: string; aoAcabar: () => void }) {
  const fim = new Date(prazo).getTime();
  const [restante, setRestante] = useState<number | null>(null);
  const acabouRef = useRef(false);

  useEffect(() => {
    const passo = () => {
      const r = Math.max(0, fim - Date.now());
      setRestante(r);
      if (r === 0 && !acabouRef.current) {
        acabouRef.current = true;
        aoAcabar();
      }
    };
    passo();
    const id = window.setInterval(passo, 1000);
    return () => window.clearInterval(id);
  }, [fim, aoAcabar]);

  // Antes de montar no navegador, não mostra número nenhum (evita hora errada no HTML).
  if (restante === null) return <span className="text-sm text-secundario">Tempo</span>;
  const total = Math.ceil(restante / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dois = (n: number) => String(n).padStart(2, "0");
  const pouco = restante < 5 * 60_000;
  return (
    <p
      role="timer"
      aria-label="Tempo restante"
      className={`text-lg font-semibold tabular-nums ${pouco ? "text-erro" : "text-tinta"}`}
    >
      {h > 0 ? `${h}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`}
    </p>
  );
}
