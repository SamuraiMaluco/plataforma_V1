"use client";

import { MAX_QUESTOES_SIMULADO } from "@app/validators";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso, Botao } from "@/components/ui";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import {
  adicionarCompiladoAoSimulado,
  adicionarQuestao,
  apagarSimulado,
  gerarPorRegra,
  moverQuestao,
  publicarSimulado,
  removerQuestao,
  reordenarSimulado,
} from "../../../acoes";

type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

/** Roda uma Server Action e devolve a mensagem para a tela; nunca deixa o botão girando. */
function useAcao() {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  function rodar(acao: () => Promise<Resultado>, sucesso?: string) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem ?? "Não foi possível concluir." });
        else if (r.mensagem || sucesso) setMensagem({ tipo: "sucesso", texto: r.mensagem ?? (sucesso as string) });
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }
  return { pendente, mensagem, rodar };
}

// --- Publicar / apagar -------------------------------------------------------

export function AcoesSimulado({
  simuladoId,
  publicado,
  vazio,
}: {
  simuladoId: string;
  publicado: boolean;
  vazio: boolean;
}) {
  const { pendente, mensagem, rodar } = useAcao();
  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        {!publicado ? (
          <Botao
            type="button"
            variante="texto"
            className="text-erro! hover:bg-erro-claro!"
            disabled={pendente}
            onClick={() => {
              if (window.confirm("Apagar este simulado? As questões continuam no banco.")) {
                rodar(() => apagarSimulado(simuladoId));
              }
            }}
          >
            Apagar simulado
          </Botao>
        ) : null}
        <Botao
          type="button"
          variante={publicado ? "secundario" : "primario"}
          disabled={pendente || (!publicado && vazio)}
          onClick={() => rodar(() => publicarSimulado(simuladoId, !publicado))}
        >
          {pendente ? "Aguarde…" : publicado ? "Voltar para rascunho" : "Publicar simulado"}
        </Botao>
      </div>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}

// --- Ordem das questões -------------------------------------------------------

/** Organizar por disciplina ou embaralhar (tudo ou dentro de cada disciplina) com um clique. */
export function OrdenarQuestoes({ simuladoId }: { simuladoId: string }) {
  const { pendente, mensagem, rodar } = useAcao();
  const botao =
    "min-h-9 rounded-lg border border-borda-forte bg-cartao px-3 text-sm font-medium hover:bg-hover disabled:opacity-55";
  return (
    <div className="flex flex-col gap-2 border-b border-borda px-5 py-3 sm:px-6">
      <fieldset className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">Organizar as questões</legend>
        <span className="text-[13px] text-secundario">Organizar:</span>
        <button
          type="button"
          className={botao}
          disabled={pendente}
          onClick={() => rodar(() => reordenarSimulado(simuladoId, "disciplina"))}
        >
          Por disciplina
        </button>
        <button
          type="button"
          className={botao}
          disabled={pendente}
          onClick={() => rodar(() => reordenarSimulado(simuladoId, "embaralhar-disciplina"))}
        >
          Embaralhar dentro de cada disciplina
        </button>
        <button
          type="button"
          className={botao}
          disabled={pendente}
          onClick={() => rodar(() => reordenarSimulado(simuladoId, "embaralhar"))}
        >
          Embaralhar tudo
        </button>
      </fieldset>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}

// --- Lista de questões do simulado ------------------------------------------

export type ItemSimulado = {
  questaoId: string;
  numero: number;
  /** Rótulo do status quando a questão saiu do ar (anulada, desatualizada…). */
  foraDoAr?: string;
  disciplina: string;
  origem: string;
  enunciado: string;
};

export function ListaQuestoesSimulado({ simuladoId, itens }: { simuladoId: string; itens: ItemSimulado[] }) {
  const { pendente, mensagem, rodar } = useAcao();
  if (itens.length === 0) {
    return (
      <div className="px-6 py-10 text-center">
        <p className="font-semibold">Simulado vazio</p>
        <p className="mx-auto mt-1 max-w-md text-secundario">
          Sorteie por disciplina ou busque no banco e adicione uma a uma.
        </p>
      </div>
    );
  }
  return (
    <div>
      {mensagem ? (
        <div className="px-5 pt-4 sm:px-6">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
        </div>
      ) : null}
      <ol aria-label="Questões do simulado" className="divide-y divide-borda" aria-busy={pendente}>
        {itens.map((q, i) => (
          <li key={q.questaoId} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
            <span className="mt-0.5 w-7 shrink-0 text-right text-sm font-semibold tabular-nums text-secundario">
              {i + 1}.
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-secundario">
                <Link href={`/admin/questoes/${q.questaoId}`} className="font-semibold text-tinta hover:text-foco">
                  Q {q.numero}
                </Link>
                <span>{q.disciplina}</span>
                <span>{q.origem}</span>
                {q.foraDoAr ? <span className="font-semibold text-erro">{q.foraDoAr}</span> : null}
              </div>
              <p className="mt-1 line-clamp-2 font-serif text-[15px] leading-relaxed">{q.enunciado}</p>
            </div>
            <div className="flex shrink-0 items-center gap-0.5">
              <BotaoMini
                rotulo={`Subir questão ${i + 1}`}
                disabled={pendente || i === 0}
                onClick={() => rodar(() => moverQuestao(simuladoId, q.questaoId, -1))}
              >
                ↑
              </BotaoMini>
              <BotaoMini
                rotulo={`Descer questão ${i + 1}`}
                disabled={pendente || i === itens.length - 1}
                onClick={() => rodar(() => moverQuestao(simuladoId, q.questaoId, 1))}
              >
                ↓
              </BotaoMini>
              <button
                type="button"
                disabled={pendente}
                onClick={() => rodar(() => removerQuestao(simuladoId, q.questaoId))}
                className="ml-1 min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
              >
                Tirar
              </button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function BotaoMini({ rotulo, children, ...props }: React.ComponentProps<"button"> & { rotulo: string }) {
  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      className="flex size-9 items-center justify-center rounded-lg text-secundario hover:bg-superficie hover:text-tinta disabled:opacity-35"
      {...props}
    >
      {children}
    </button>
  );
}

// --- Gerar por regra ---------------------------------------------------------

export type DisciplinaRegra = {
  id: string;
  nome: string;
  disponiveis: number;
  assuntos: { id: string; nome: string; nivel: number }[];
};

export function GerarPorRegra({
  simuladoId,
  disciplinas,
  noSimulado,
}: {
  simuladoId: string;
  disciplinas: DisciplinaRegra[];
  noSimulado: number;
}) {
  const { pendente, mensagem, rodar } = useAcao();
  const [linhas, setLinhas] = useState(() =>
    disciplinas.map((d) => ({ disciplinaId: d.id, assuntoId: "", quantidade: "" })),
  );
  const total = linhas.reduce((t, l) => t + (Number.parseInt(l.quantidade, 10) || 0), 0);
  const cabem = MAX_QUESTOES_SIMULADO - noSimulado;

  function mudar(i: number, campo: "assuntoId" | "quantidade", valor: string) {
    setLinhas((atual) => atual.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));
  }

  function gerar() {
    const itens = linhas
      .filter((l) => (Number.parseInt(l.quantidade, 10) || 0) > 0)
      .map((l) => ({ disciplinaId: l.disciplinaId, assuntoId: l.assuntoId || undefined, quantidade: l.quantidade }));
    rodar(async () => {
      const r = await gerarPorRegra(simuladoId, { itens });
      if (r.ok) setLinhas((atual) => atual.map((l) => ({ ...l, quantidade: "" })));
      return r;
    });
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        gerar();
      }}
      className="flex flex-col gap-3 p-5 sm:p-6"
    >
      <p className="text-sm text-secundario">
        Diga quantas questões quer de cada disciplina. O sistema sorteia entre as publicadas que ainda não estão aqui e
        coloca no fim da lista.
      </p>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <div className="flex flex-col divide-y divide-borda rounded-lg border border-borda">
        {disciplinas.map((d, i) => {
          const linha = linhas[i];
          if (!linha) return null;
          return (
            <div
              key={d.id}
              className="grid grid-cols-[minmax(0,1fr)] items-center gap-2 px-3 py-2.5 sm:grid-cols-[1fr_minmax(0,180px)_88px]"
            >
              <div>
                <p className="text-sm font-medium">{d.nome}</p>
                <p className="text-xs text-secundario">
                  {d.disponiveis} {d.disponiveis === 1 ? "disponível" : "disponíveis"}
                </p>
              </div>
              <label className="sr-only" htmlFor={`regra-assunto-${d.id}`}>
                Assunto de {d.nome}
              </label>
              <select
                id={`regra-assunto-${d.id}`}
                value={linha.assuntoId}
                onChange={(e) => mudar(i, "assuntoId", e.target.value)}
                className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-2 text-sm"
              >
                <option value="">Todos os assuntos</option>
                {d.assuntos.map((a) => (
                  <option key={a.id} value={a.id}>
                    {" ".repeat(a.nivel - 1)}
                    {a.nome}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor={`regra-qtd-${d.id}`}>
                Quantidade de {d.nome}
              </label>
              <input
                id={`regra-qtd-${d.id}`}
                inputMode="numeric"
                placeholder="0"
                value={linha.quantidade}
                onChange={(e) => mudar(i, "quantidade", e.target.value.replace(/\D/g, "").slice(0, 3))}
                className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-3 text-right text-sm tabular-nums"
              />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className={`text-sm ${total > cabem ? "text-erro" : "text-secundario"}`}>
          {total > cabem ? `Cabem só mais ${cabem} questões neste simulado.` : `${total} para sortear.`}
        </p>
        <Botao type="submit" variante="secundario" disabled={pendente || total === 0 || total > cabem}>
          {pendente ? "Sorteando…" : "Sortear e adicionar"}
        </Botao>
      </div>
    </form>
  );
}

// --- Adicionar do banco ------------------------------------------------------

export function BotaoAdicionar({ simuladoId, questaoId }: { simuladoId: string; questaoId: string }) {
  const { pendente, mensagem, rodar } = useAcao();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => rodar(() => adicionarQuestao(simuladoId, questaoId))}
        className="min-h-9 rounded-lg border border-borda-forte px-3 text-sm font-semibold text-foco hover:bg-hover disabled:opacity-55"
      >
        {pendente ? "Adicionando…" : "Adicionar"}
      </button>
      {mensagem?.tipo === "erro" ? (
        <span role="alert" className="max-w-56 text-right text-xs text-erro">
          {mensagem.texto}
        </span>
      ) : null}
    </span>
  );
}

// --- Compilados ---------------------------------------------------------------

/** Junta ao simulado as questões de um compilado de questões. */
export function DeCompilado({
  simuladoId,
  compilados,
}: {
  simuladoId: string;
  compilados: { id: string; titulo: string; total: number }[];
}) {
  const { pendente, mensagem, rodar } = useAcao();
  const [escolhido, setEscolhido] = useState(compilados[0]?.id ?? "");
  if (compilados.length === 0) {
    return (
      <p className="p-5 text-sm text-secundario sm:p-6">
        Junte questões em compilados no{" "}
        <Link href="/admin/questoes" className="font-medium text-foco">
          banco de questões
        </Link>{" "}
        (botão “+ Compilado”) e traga todas para cá de uma vez.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3 p-5 sm:p-6">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
          Compilado
          <select
            value={escolhido}
            onChange={(e) => setEscolhido(e.target.value)}
            className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
          >
            {compilados.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titulo} ({c.total})
              </option>
            ))}
          </select>
        </label>
        <Botao
          type="button"
          variante="secundario"
          disabled={pendente || !escolhido}
          onClick={() => rodar(() => adicionarCompiladoAoSimulado(simuladoId, escolhido))}
        >
          {pendente ? "Adicionando…" : "Adicionar todas"}
        </Botao>
      </div>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}
