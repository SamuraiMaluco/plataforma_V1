import { prisma } from "@app/db";
import { ROTULO_ORDEM, ROTULO_PUBLICACAO } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { FormSimulado } from "../concursos/form-simulado";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Simulados" };

export default async function PaginaSimulados({ searchParams }: PageProps<"/admin/simulados">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const busca = await searchParams;
  const curso = z.uuid().safeParse(busca.curso).success ? (busca.curso as string) : undefined;
  const [simulados, cursos] = await Promise.all([
    prisma.simulado.findMany({
      where: curso ? { concursoId: curso } : {},
      orderBy: [{ concurso: { nome: "asc" } }, { criadoEm: "asc" }],
      select: {
        id: true,
        titulo: true,
        status: true,
        tempoMinutos: true,
        ordemAluno: true,
        concurso: { select: { id: true, nome: true } },
        _count: { select: { questoes: true, tentativas: true } },
      },
    }),
    prisma.concurso.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Simulados"
        descricao="Monte provas com questões do banco: tempo, ordem das questões (organizar por disciplina ou embaralhar) e sorteio por disciplina. Cada simulado pertence a um curso."
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Cartao>
          {cursos.length > 1 ? (
            <search className="border-b border-borda px-5 py-4 sm:px-6">
              <form action="/admin/simulados" className="flex flex-wrap items-end gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium">
                  Curso
                  <select
                    name="curso"
                    defaultValue={curso ?? ""}
                    className="min-h-11 max-w-72 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
                  >
                    <option value="">Todos</option>
                    {cursos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="submit"
                  className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
                >
                  Filtrar
                </button>
              </form>
            </search>
          ) : null}
          {simulados.length === 0 ? (
            <EstadoVazio titulo={curso ? "Nenhum simulado neste curso" : "Nenhum simulado ainda"}>
              Crie o primeiro ao lado e monte com questões do banco.
            </EstadoVazio>
          ) : (
            <ul className="divide-y divide-borda">
              {simulados.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/admin/concursos/${s.concurso.id}/simulados/${s.id}`}
                    className="block px-5 py-4 hover:bg-superficie sm:px-6"
                  >
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold">{s.titulo}</span>
                      <Selo tom={s.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[s.status]}</Selo>
                    </span>
                    <span className="mt-1 block text-[13px] text-secundario">
                      {s.concurso.nome} · {s._count.questoes} {s._count.questoes === 1 ? "questão" : "questões"} ·{" "}
                      {s.tempoMinutos ? `${s.tempoMinutos} min` : "sem limite de tempo"} ·{" "}
                      {s.ordemAluno === "FIXA" ? "ordem fixa" : "embaralhado por aluno"}
                      {s._count.tentativas > 0
                        ? ` · feito ${s._count.tentativas} ${s._count.tentativas === 1 ? "vez" : "vezes"}`
                        : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Cartao>

        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Novo simulado</h2>
          {cursos.length === 0 ? (
            <p className="p-5 text-sm text-secundario sm:p-6">
              Crie um{" "}
              <Link href="/admin/concursos" className="font-medium text-foco">
                curso
              </Link>{" "}
              antes: as questões do simulado vêm das matérias dele.
            </p>
          ) : (
            <>
              <FormSimulado cursos={cursos} />
              <p className="border-t border-borda px-5 py-4 text-[13px] text-secundario sm:px-6">
                {ROTULO_ORDEM.EMBARALHADA}: cada tentativa recebe uma ordem diferente. Dá para mudar depois.
              </p>
            </>
          )}
        </Cartao>
      </div>
    </div>
  );
}
