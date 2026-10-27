"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui";
import type { Resultado } from "@/lib/acao";
import { adicionarAulaAoCurso, moverAulaNoCurso, removerAulaDoCurso } from "../../../aulas/acoes";

type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

/** Roda uma Server Action e devolve a mensagem para a tela; nunca deixa o botão girando. */
function useAcao() {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  function rodar(acao: () => Promise<Resultado>) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem ?? "Não foi possível concluir." });
        else if (r.mensagem) setMensagem({ tipo: "sucesso", texto: r.mensagem });
      } catch {
        setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
      }
    });
  }
  return { pendente, mensagem, rodar };
}

export type AulaNoCurso = { aulaId: string; titulo: string; detalhe: string; rascunho: boolean };
export type GrupoCurso = { disciplina: string; aulas: AulaNoCurso[] };

/** Aulas do curso, agrupadas por disciplina como o aluno vê. Subir/descer vale dentro da disciplina. */
export function ListaCurso({ concursoId, grupos }: { concursoId: string; grupos: GrupoCurso[] }) {
  const { pendente, mensagem, rodar } = useAcao();
  if (grupos.length === 0) {
    return (
      <div className="px-6 py-10 text-center">
        <p className="font-semibold">Curso vazio</p>
        <p className="mx-auto mt-1 max-w-md text-secundario">Adicione aulas publicadas das disciplinas do edital.</p>
      </div>
    );
  }
  return (
    <div aria-busy={pendente}>
      {mensagem ? (
        <div className="px-5 pt-4 sm:px-6">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
        </div>
      ) : null}
      {grupos.map((g) => (
        <section key={g.disciplina} aria-label={g.disciplina}>
          <h3 className="border-b border-borda bg-superficie px-5 py-2 text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario sm:px-6">
            {g.disciplina}
          </h3>
          <ol className="divide-y divide-borda">
            {g.aulas.map((a, i) => (
              <li key={a.aulaId} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                <span className="w-6 shrink-0 text-right text-sm font-semibold tabular-nums text-secundario">
                  {i + 1}.
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/aulas/${a.aulaId}`} className="font-medium hover:text-foco">
                    {a.titulo}
                  </Link>
                  <p className="text-[13px] text-secundario">
                    {a.detalhe}
                    {a.rascunho ? (
                      <span className="font-semibold text-erro"> · voltou a rascunho (o aluno não vê)</span>
                    ) : null}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <BotaoMini
                    rotulo={`Subir aula ${a.titulo}`}
                    disabled={pendente || i === 0}
                    onClick={() => rodar(() => moverAulaNoCurso(concursoId, a.aulaId, -1))}
                  >
                    ↑
                  </BotaoMini>
                  <BotaoMini
                    rotulo={`Descer aula ${a.titulo}`}
                    disabled={pendente || i === g.aulas.length - 1}
                    onClick={() => rodar(() => moverAulaNoCurso(concursoId, a.aulaId, 1))}
                  >
                    ↓
                  </BotaoMini>
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => rodar(() => removerAulaDoCurso(concursoId, a.aulaId))}
                    className="ml-1 min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
                  >
                    Tirar
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export function BotaoAdicionarAula({ concursoId, aulaId }: { concursoId: string; aulaId: string }) {
  const { pendente, mensagem, rodar } = useAcao();
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => rodar(() => adicionarAulaAoCurso(concursoId, aulaId))}
        className="min-h-9 rounded-lg border border-borda-forte px-3 text-sm font-semibold hover:bg-[#eef2f7] disabled:opacity-55"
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
