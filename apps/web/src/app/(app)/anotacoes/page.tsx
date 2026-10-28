import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { ListaAnotacoes } from "@/components/lista-anotacoes";
import { Cartao } from "@/components/ui";
import { acessoDoAluno } from "@/lib/acesso";
import { anotacoesDoAluno } from "@/lib/anotacoes";
import { exigirUsuario } from "@/lib/sessao";

export const instant = false;

export const metadata: Metadata = { title: "Anotações" };

const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default async function Anotacoes() {
  const usuario = await exigirUsuario();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const [disciplinas, recentes, cursos] = await Promise.all([
    prisma.disciplina.findMany({
      // Matéria com conteúdo publicado, ou em que o aluno já escreveu.
      where: {
        // Matérias dos cursos dele (admin: as com conteúdo), mais as em que ele já escreveu.
        OR: [
          acesso.admin ? { questoes: { some: { status: "PUBLICADA" } } } : { id: { in: [...acesso.disciplinas] } },
          { notas: { some: { usuarioId: usuario.id } } },
        ],
      },
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        notas: {
          where: { usuarioId: usuario.id },
          orderBy: { atualizadaEm: "desc" },
          take: 1,
          select: { atualizadaEm: true },
        },
        _count: { select: { notas: { where: { usuarioId: usuario.id } } } },
      },
    }),
    anotacoesDoAluno(usuario.id, {}, 5),
    // Os cursos dele, com as matérias na ordem do edital: é por eles que as anotações se organizam.
    prisma.concurso.findMany({
      where: { id: { in: [...acesso.cursos] } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, disciplinas: { orderBy: { ordem: "asc" }, select: { disciplinaId: true } } },
    }),
  ]);
  const porId = new Map(disciplinas.map((d) => [d.id, d]));
  const grupos = cursos
    .map((c) => ({
      id: c.id,
      nome: c.nome,
      materias: c.disciplinas.map((d) => porId.get(d.disciplinaId)).filter((d) => d !== undefined),
    }))
    .filter((g) => g.materias.length > 0);
  // Matérias fora dos cursos dele (curso vencido, ou admin): ficam juntas no fim.
  const noCurso = new Set(grupos.flatMap((g) => g.materias.map((m) => m.id)));
  const outras = disciplinas.filter((d) => !noCurso.has(d.id));
  if (outras.length > 0) {
    grupos.push({ id: "outras", nome: grupos.length > 0 ? "Outras matérias" : "Matérias", materias: outras });
  }

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Anotações</h1>
        <p className="mt-1 text-secundario">
          Anotações rápidas: o macete, a regra, a pegadinha que você não quer esquecer. Cada uma fica no curso e na
          matéria onde você escreveu. Só você vê.
        </p>
      </header>

      {recentes.length > 0 ? (
        <section aria-labelledby="recentes">
          <h2 id="recentes" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Continuar de onde parou
          </h2>
          <Cartao className="mt-2">
            <ListaAnotacoes notas={recentes} />
          </Cartao>
        </section>
      ) : null}

      {disciplinas.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Ainda não há matérias</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            As matérias dos seus cursos aparecem aqui para você anotar.
          </p>
        </Cartao>
      ) : (
        <div className="flex flex-col gap-6">
          {grupos.map((g) => (
            <section key={g.id} aria-labelledby={`curso-${g.id}`}>
              <h2
                id={`curso-${g.id}`}
                className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario"
              >
                {g.nome}
              </h2>
              <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                {g.materias.map((d) => (
                  <li key={d.id}>
                    <Link href={`/anotacoes/${d.id}`} className="block h-full">
                      <Cartao className="flex h-full flex-col px-5 py-4 transition hover:border-borda-forte">
                        <span className="font-semibold">{d.nome}</span>
                        <span className="mt-auto pt-3 text-[13px] text-secundario">
                          {d._count.notas === 0
                            ? "Nenhuma anotação"
                            : `${d._count.notas} ${d._count.notas === 1 ? "anotação" : "anotações"} · ${quando.format(d.notas[0]?.atualizadaEm ?? new Date())}`}
                        </span>
                      </Cartao>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
