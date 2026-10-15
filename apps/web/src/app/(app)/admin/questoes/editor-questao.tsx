"use client";

import {
  errosPorCampo,
  LETRAS,
  type QuestaoEntrada,
  questaoSchema,
  ROTULO_STATUS,
  ROTULO_TIPO,
  STATUS_QUESTAO,
  TIPOS_QUESTAO,
} from "@app/validators";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { AreaTexto, Aviso, Botao, Campo, Cartao, Seletor } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { apagarQuestao, salvarQuestao } from "./acoes";
import type { OpcoesEditor } from "./opcoes";
import { PreviaQuestao } from "./previa-questao";

type Tipo = (typeof TIPOS_QUESTAO)[number];
type Status = (typeof STATUS_QUESTAO)[number];
type Letra = (typeof LETRAS)[number];
type Alternativa = { letra: Letra; texto: string; correta: boolean };

export type ValoresQuestao = {
  tipo: Tipo;
  status: Status;
  enunciado: string;
  comentario: string;
  disciplinaId: string;
  assuntoIds: string[];
  bancaId: string;
  orgaoId: string;
  ano: string;
  alternativas: Alternativa[];
  gabarito: "" | "C" | "E";
};

export const QUESTAO_VAZIA: ValoresQuestao = {
  tipo: "MULTIPLA_ESCOLHA",
  status: "RASCUNHO",
  enunciado: "",
  comentario: "",
  disciplinaId: "",
  assuntoIds: [],
  bancaId: "",
  orgaoId: "",
  ano: "",
  alternativas: LETRAS.map((letra) => ({ letra, texto: "", correta: false })),
  gabarito: "",
};

/** O formato que o servidor valida. Campos vazios viram ausentes. */
function paraEntrada(v: ValoresQuestao): QuestaoEntrada {
  const comum = {
    status: v.status,
    enunciado: v.enunciado,
    comentario: v.comentario.trim() || undefined,
    disciplinaId: v.disciplinaId,
    assuntoIds: v.assuntoIds,
    bancaId: v.bancaId || undefined,
    orgaoId: v.orgaoId || undefined,
    ano: v.ano.trim() || undefined,
  };
  if (v.tipo === "CERTO_ERRADO") {
    return { tipo: "CERTO_ERRADO", ...comum, gabarito: (v.gabarito || undefined) as "C" | "E" };
  }
  return { tipo: "MULTIPLA_ESCOLHA", ...comum, alternativas: v.alternativas };
}

export function EditorQuestao({
  id,
  numero,
  inicial,
  opcoes,
  mensagemInicial,
}: {
  id?: string;
  numero?: number;
  inicial: ValoresQuestao;
  opcoes: OpcoesEditor;
  mensagemInicial?: string;
}) {
  const router = useRouter();
  const pronto = usePronto();
  const [v, setV] = useState<ValoresQuestao>(inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(
    mensagemInicial ? { tipo: "sucesso", texto: mensagemInicial } : null,
  );
  const [alterado, setAlterado] = useState(false);
  const [salvando, iniciarSalvar] = useTransition();
  const [apagando, iniciarApagar] = useTransition();

  // Avisa antes de sair da página com alterações não salvas.
  useEffect(() => {
    if (!alterado) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [alterado]);

  function mudar<K extends keyof ValoresQuestao>(campo: K, valor: ValoresQuestao[K]) {
    setV((atual) => ({ ...atual, [campo]: valor }));
    setAlterado(true);
  }

  const disciplina = opcoes.disciplinas.find((d) => d.id === v.disciplinaId);
  const assuntosDaDisciplina = disciplina?.assuntos ?? [];

  function trocarDisciplina(disciplinaId: string) {
    // Assuntos são da disciplina: trocar a disciplina limpa a seleção.
    setV((atual) => ({ ...atual, disciplinaId, assuntoIds: [] }));
    setAlterado(true);
  }

  function alternarAssunto(assuntoId: string) {
    mudar(
      "assuntoIds",
      v.assuntoIds.includes(assuntoId) ? v.assuntoIds.filter((a) => a !== assuntoId) : [...v.assuntoIds, assuntoId],
    );
  }

  function mudarAlternativa(i: number, texto: string) {
    mudar(
      "alternativas",
      v.alternativas.map((a, j) => (j === i ? { ...a, texto } : a)),
    );
  }

  function marcarCorreta(i: number) {
    mudar(
      "alternativas",
      v.alternativas.map((a, j) => ({ ...a, correta: j === i })),
    );
  }

  function quantidade(n: 4 | 5) {
    if (n === 4) mudar("alternativas", v.alternativas.slice(0, 4));
    else mudar("alternativas", [...v.alternativas, { letra: "E", texto: "", correta: false }]);
  }

  function salvar() {
    setAviso(null);
    const entrada = paraEntrada(v);
    // Mesma validação do servidor, aqui só para responder na hora.
    const local = questaoSchema.safeParse(entrada);
    if (!local.success) {
      setErros(errosPorCampo(local.error));
      setAviso({ tipo: "erro", texto: "Confira os campos marcados." });
      return;
    }
    setErros({});
    iniciarSalvar(async () => {
      try {
        const r = await salvarQuestao(entrada, id);
        if (!r.ok) {
          setErros(r.erros ?? {});
          setAviso({ tipo: "erro", texto: r.mensagem ?? "Confira os campos marcados." });
          return;
        }
        setAlterado(false);
        if (!id && r.id) {
          router.replace(`/admin/questoes/${r.id}?salva=1`);
          return;
        }
        setAviso({ tipo: "sucesso", texto: r.mensagem ?? "Questão salva." });
      } catch {
        setAviso({ tipo: "erro", texto: "Sem conexão com o servidor. Suas alterações continuam aqui; tente de novo." });
      }
    });
  }

  function apagar() {
    if (!id || !window.confirm("Apagar este rascunho? Isso não pode ser desfeito.")) return;
    iniciarApagar(async () => {
      try {
        const r = await apagarQuestao(id);
        if (!r.ok) {
          setAviso({ tipo: "erro", texto: r.mensagem ?? "Não foi possível apagar." });
          return;
        }
        setAlterado(false);
        router.replace("/admin/questoes");
      } catch {
        setAviso({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
      }
    });
  }

  const caminhoAssuntos = useMemo(() => {
    const porId = new Map(assuntosDaDisciplina.map((a) => [a.id, a.nome]));
    return v.assuntoIds.map((a) => porId.get(a)).filter(Boolean) as string[];
  }, [assuntosDaDisciplina, v.assuntoIds]);

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <form
        method="post"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          salvar();
        }}
        className="flex flex-col gap-6"
      >
        {aviso ? <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso> : null}

        <Cartao className="flex flex-col gap-5 p-5 sm:p-6">
          <fieldset>
            <legend className="text-sm font-medium">Formato</legend>
            <div className="mt-1.5 inline-flex rounded-lg border border-borda-forte p-1">
              {TIPOS_QUESTAO.map((t) => (
                <label
                  key={t}
                  className={`flex min-h-9 cursor-pointer items-center rounded-md px-3 text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-foco ${
                    v.tipo === t ? "bg-foco text-white" : "text-secundario hover:text-tinta"
                  }`}
                >
                  <input
                    type="radio"
                    name="tipo"
                    value={t}
                    checked={v.tipo === t}
                    onChange={() => mudar("tipo", t)}
                    className="sr-only"
                  />
                  {ROTULO_TIPO[t]}
                </label>
              ))}
            </div>
          </fieldset>

          <Seletor
            id="disciplina"
            rotulo="Disciplina"
            value={v.disciplinaId}
            onChange={(e) => trocarDisciplina(e.target.value)}
            erro={erros.disciplinaId}
          >
            <option value="">Escolha</option>
            {opcoes.disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </Seletor>

          <fieldset aria-describedby={erros.assuntoIds ? "assuntos-erro" : undefined}>
            <legend className="text-sm font-medium">Assuntos</legend>
            {!disciplina ? (
              <p className="mt-1.5 text-sm text-secundario">Escolha a disciplina para ver os assuntos.</p>
            ) : assuntosDaDisciplina.length === 0 ? (
              <p className="mt-1.5 text-sm text-secundario">Esta disciplina ainda não tem assuntos cadastrados.</p>
            ) : (
              <div
                className={`mt-1.5 max-h-56 overflow-y-auto rounded-lg border p-2 ${erros.assuntoIds ? "border-erro" : "border-borda-forte"}`}
              >
                {assuntosDaDisciplina.map((a) => (
                  <label
                    key={a.id}
                    className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm hover:bg-superficie"
                    style={{ paddingLeft: `${(a.nivel - 1) * 20 + 8}px` }}
                  >
                    <input
                      type="checkbox"
                      checked={v.assuntoIds.includes(a.id)}
                      onChange={() => alternarAssunto(a.id)}
                      className="size-4 accent-foco"
                    />
                    <span className={a.nivel === 1 ? "font-medium" : ""}>{a.nome}</span>
                  </label>
                ))}
              </div>
            )}
            {erros.assuntoIds ? (
              <p id="assuntos-erro" className="mt-1.5 text-sm text-erro">
                {erros.assuntoIds}
              </p>
            ) : null}
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">Origem (opcional)</legend>
            <p className="mt-0.5 text-[13px] text-secundario">
              De onde a questão veio. Só informa: a questão pode entrar em simulado de qualquer concurso.
            </p>
            <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_1fr_110px]">
              <Seletor
                id="banca"
                rotulo="Banca"
                value={v.bancaId}
                onChange={(e) => mudar("bancaId", e.target.value)}
                erro={erros.bancaId}
              >
                <option value="">Nenhuma</option>
                {opcoes.bancas.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.rotulo}
                  </option>
                ))}
              </Seletor>
              <Seletor
                id="orgao"
                rotulo="Órgão"
                value={v.orgaoId}
                onChange={(e) => mudar("orgaoId", e.target.value)}
                erro={erros.orgaoId}
              >
                <option value="">Nenhum</option>
                {opcoes.orgaos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.rotulo}
                  </option>
                ))}
              </Seletor>
              <Campo
                id="ano"
                rotulo="Ano"
                inputMode="numeric"
                maxLength={4}
                placeholder="2024"
                value={v.ano}
                onChange={(e) => mudar("ano", e.target.value)}
                erro={erros.ano}
              />
            </div>
          </fieldset>
        </Cartao>

        <Cartao className="flex flex-col gap-5 p-5 sm:p-6">
          <AreaTexto
            id="enunciado"
            rotulo={v.tipo === "CERTO_ERRADO" ? "Item (o que o aluno julga)" : "Enunciado"}
            value={v.enunciado}
            onChange={(e) => mudar("enunciado", e.target.value)}
            erro={erros.enunciado}
            dica="Quebras de linha são mantidas. Texto-base e comando podem ficar aqui."
            rows={7}
            serifa
          />

          {v.tipo === "MULTIPLA_ESCOLHA" ? (
            <fieldset className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <legend className="text-sm font-medium">Alternativas — marque a correta</legend>
                <div className="flex gap-1 text-sm">
                  {([4, 5] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => quantidade(n)}
                      aria-pressed={v.alternativas.length === n}
                      className={`min-h-9 rounded-lg px-3 font-medium ${
                        v.alternativas.length === n ? "bg-foco-claro text-foco" : "text-secundario hover:bg-superficie"
                      }`}
                    >
                      {n} alternativas
                    </button>
                  ))}
                </div>
              </div>
              {v.alternativas.map((a, i) => {
                const erroTexto = erros[`alternativas.${i}.texto`];
                return (
                  <div key={a.letra} className="flex items-start gap-3">
                    <label
                      className={`mt-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-foco ${
                        a.correta
                          ? "border-acerto bg-acerto text-white"
                          : "border-borda-forte text-tinta hover:border-acerto"
                      }`}
                      title={`Marcar ${a.letra} como correta`}
                    >
                      <input
                        type="radio"
                        name="correta"
                        checked={a.correta}
                        onChange={() => marcarCorreta(i)}
                        className="sr-only"
                        aria-label={`${a.letra} é a correta`}
                      />
                      {a.letra}
                    </label>
                    <div className="flex flex-1 flex-col gap-1">
                      <label htmlFor={`alt-${a.letra}`} className="sr-only">
                        Texto da alternativa {a.letra}
                      </label>
                      <textarea
                        id={`alt-${a.letra}`}
                        value={a.texto}
                        onChange={(e) => mudarAlternativa(i, e.target.value)}
                        rows={2}
                        aria-invalid={erroTexto ? true : undefined}
                        className={`rounded-lg border bg-cartao px-3 py-2 font-serif text-base leading-relaxed outline-none focus:border-foco focus:ring-2 focus:ring-foco/20 ${
                          erroTexto ? "border-erro" : "border-borda-forte"
                        }`}
                      />
                      {erroTexto ? <p className="text-sm text-erro">{erroTexto}</p> : null}
                    </div>
                  </div>
                );
              })}
              {erros.alternativas ? (
                <p role="alert" className="text-sm text-erro">
                  {erros.alternativas}
                </p>
              ) : null}
            </fieldset>
          ) : (
            <fieldset>
              <legend className="text-sm font-medium">Gabarito</legend>
              <div className="mt-1.5 flex gap-2">
                {(["C", "E"] as const).map((g) => (
                  <label
                    key={g}
                    className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 font-semibold has-focus-visible:outline-2 has-focus-visible:outline-foco ${
                      v.gabarito === g ? "border-acerto bg-acerto-claro text-acerto" : "border-borda-forte"
                    }`}
                  >
                    <input
                      type="radio"
                      name="gabarito"
                      value={g}
                      checked={v.gabarito === g}
                      onChange={() => mudar("gabarito", g)}
                      className="size-4 accent-acerto"
                    />
                    {g === "C" ? "Certo" : "Errado"}
                  </label>
                ))}
              </div>
              {erros.gabarito ? <p className="mt-1.5 text-sm text-erro">{erros.gabarito}</p> : null}
            </fieldset>
          )}
        </Cartao>

        <Cartao className="flex flex-col gap-5 p-5 sm:p-6">
          <AreaTexto
            id="comentario"
            rotulo="Comentário do gabarito"
            value={v.comentario}
            onChange={(e) => mudar("comentario", e.target.value)}
            erro={erros.comentario}
            dica="Explique por que a resposta está certa e as outras não. Obrigatório para publicar."
            rows={6}
            serifa
          />
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Seletor
              id="status"
              rotulo="Status"
              value={v.status}
              onChange={(e) => mudar("status", e.target.value as Status)}
              erro={erros.status}
              className="w-56"
            >
              {STATUS_QUESTAO.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_STATUS[s]}
                </option>
              ))}
            </Seletor>
            <div className="flex flex-wrap items-center gap-2">
              {id && inicial.status === "RASCUNHO" ? (
                <Botao
                  type="button"
                  variante="texto"
                  className="text-erro! hover:bg-erro-claro!"
                  onClick={apagar}
                  disabled={apagando}
                >
                  {apagando ? "Apagando…" : "Apagar rascunho"}
                </Botao>
              ) : null}
              <Botao type="submit" disabled={!pronto || salvando}>
                {salvando ? "Salvando…" : v.status === "PUBLICADA" ? "Salvar e publicar" : "Salvar"}
              </Botao>
            </div>
          </div>
          {alterado ? <p className="text-sm text-secundario">Há alterações não salvas.</p> : null}
        </Cartao>
      </form>

      <aside aria-label="Pré-visualização" className="xl:sticky xl:top-6">
        <p className="mb-2 text-[13px] font-medium uppercase tracking-[0.04em] text-secundario">Como o aluno vai ver</p>
        <PreviaQuestao
          numero={numero}
          tipo={v.tipo}
          enunciado={v.enunciado}
          comentario={v.comentario}
          alternativas={v.alternativas}
          gabarito={v.gabarito}
          disciplina={disciplina?.nome}
          assuntos={caminhoAssuntos}
          origem={
            [
              opcoes.bancas.find((b) => b.id === v.bancaId)?.sigla,
              opcoes.orgaos.find((o) => o.id === v.orgaoId)?.sigla,
              v.ano.trim(),
            ]
              .filter(Boolean)
              .join(" · ") || "Inédita"
          }
        />
      </aside>
    </div>
  );
}
