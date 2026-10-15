"use client";

import { ROTULO_SITUACAO, SITUACOES } from "@app/validators";
import Link from "next/link";
import type { ReactNode } from "react";

type Opcao = { id: string; nome: string; nivel?: number };

export type ValoresFiltro = {
  concurso?: string;
  disciplina?: string;
  assunto?: string;
  banca?: string;
  situacao: (typeof SITUACOES)[number];
};

/**
 * Filtros por GET: o link de uma busca pode ser salvo e compartilhado.
 * Concurso e disciplina mudam as opções de baixo, então enviam sozinhos ao trocar.
 */
export function Filtros({
  valores: v,
  concursos,
  disciplinas,
  assuntos,
  bancas,
}: {
  valores: ValoresFiltro;
  concursos: Opcao[];
  disciplinas: Opcao[];
  assuntos: Opcao[];
  bancas: Opcao[];
}) {
  const temFiltro = Boolean(v.concurso || v.disciplina || v.assunto || v.banca || v.situacao !== "todas");
  const enviar = (e: React.ChangeEvent<HTMLSelectElement>) => e.currentTarget.form?.requestSubmit();

  return (
    <search>
      <form action="/questoes" className="flex flex-wrap items-end gap-3">
        {concursos.length > 0 ? (
          <Filtro rotulo="Concurso" id="filtro-concurso">
            <select
              id="filtro-concurso"
              name="concurso"
              defaultValue={v.concurso ?? ""}
              onChange={enviar}
              className={estilo}
            >
              <option value="">Todos</option>
              {concursos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </Filtro>
        ) : null}
        <Filtro rotulo="Disciplina" id="filtro-disciplina">
          <select
            id="filtro-disciplina"
            name="disciplina"
            defaultValue={v.disciplina ?? ""}
            onChange={enviar}
            className={estilo}
          >
            <option value="">Todas</option>
            {disciplinas.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nome}
              </option>
            ))}
          </select>
        </Filtro>
        {v.disciplina && assuntos.length > 0 ? (
          <Filtro rotulo="Assunto" id="filtro-assunto">
            <select id="filtro-assunto" name="assunto" defaultValue={v.assunto ?? ""} className={estilo}>
              <option value="">Todos</option>
              {assuntos.map((a) => (
                <option key={a.id} value={a.id}>
                  {" ".repeat((a.nivel ?? 1) - 1)}
                  {a.nome}
                </option>
              ))}
            </select>
          </Filtro>
        ) : null}
        {bancas.length > 0 ? (
          <Filtro rotulo="Banca" id="filtro-banca">
            <select id="filtro-banca" name="banca" defaultValue={v.banca ?? ""} className={estilo}>
              <option value="">Todas</option>
              {bancas.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nome}
                </option>
              ))}
            </select>
          </Filtro>
        ) : null}
        <Filtro rotulo="Mostrar" id="filtro-situacao">
          <select id="filtro-situacao" name="situacao" defaultValue={v.situacao} className={estilo}>
            {SITUACOES.map((s) => (
              <option key={s} value={s}>
                {ROTULO_SITUACAO[s]}
              </option>
            ))}
          </select>
        </Filtro>
        <button
          type="submit"
          className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
        >
          Filtrar
        </button>
        {temFiltro ? (
          <Link href="/questoes" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-foco">
            Limpar filtros
          </Link>
        ) : null}
      </form>
    </search>
  );
}

const estilo = "min-h-11 max-w-64 rounded-lg border border-borda-forte bg-cartao px-3 font-normal";

function Filtro({ rotulo, id, children }: { rotulo: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <label htmlFor={id} className="font-medium">
        {rotulo}
      </label>
      {children}
    </div>
  );
}
