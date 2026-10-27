import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cartao } from "@/components/ui";
import { assistidasDoAluno, cursoPublicado, miniatura, progresso } from "@/lib/cursos";
import { exigirUsuario } from "@/lib/sessao";

export const instant = false;

async function buscar(id: string) {
  return z.uuid().safeParse(id).success ? cursoPublicado(id) : null;
}

export async function generateMetadata({ params }: PageProps<"/aulas/[concursoId]">) {
  await exigirUsuario();
  const c = await buscar((await params).concursoId);
  return { title: c ? `Aulas · ${c.nome}` : "Aulas" };
}

export default async function CursoDoConcurso({ params }: PageProps<"/aulas/[concursoId]">) {
  const usuario = await exigirUsuario();
  const curso = await buscar((await params).concursoId);
  if (!curso) notFound();
  const assistidas = await assistidasDoAluno(
    usuario.id,
    curso.aulas.map((a) => a.id),
  );
  const p = progresso(curso, assistidas);

  // Grupos por disciplina, na ordem em que as aulas já vêm (ordem do edital).
  const grupos: { disciplina: string; aulas: typeof curso.aulas }[] = [];
  for (const a of curso.aulas) {
    const ultimo = grupos.at(-1);
    if (ultimo?.disciplina === a.disciplina) ultimo.aulas.push(a);
    else grupos.push({ disciplina: a.disciplina, aulas: [a] });
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/aulas" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todos os cursos
        </Link>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.025em]">{curso.nome}</h1>
        <p className="mt-1 text-secundario">
          {p.feitas} de {p.total} {p.total === 1 ? "aula assistida" : "aulas assistidas"}
          {p.proxima ? (
            <>
              {" · "}
              <Link href={`/aulas/${curso.id}/${p.proxima.id}`} className="font-semibold text-foco">
                {p.feitas === 0 ? "Começar" : "Continuar de onde parei"} →
              </Link>
            </>
          ) : null}
        </p>
      </div>

      {grupos.map((g) => (
        <section key={g.disciplina} aria-label={g.disciplina}>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">{g.disciplina}</h2>
          <Cartao className="mt-2">
            <ol className="divide-y divide-borda">
              {g.aulas.map((a) => {
                const vista = assistidas.has(a.id);
                return (
                  <li key={a.id}>
                    <Link
                      href={`/aulas/${curso.id}/${a.id}`}
                      className="flex items-center gap-4 px-4 py-3 hover:bg-superficie sm:px-5"
                    >
                      {/* Miniatura decorativa: o título ao lado já diz tudo. */}
                      {/* biome-ignore lint/performance/noImgElement: miniatura externa do YouTube, sem otimização do Next */}
                      <img
                        src={miniatura(a.videoId)}
                        alt=""
                        width={112}
                        height={63}
                        loading="lazy"
                        className="hidden aspect-video w-28 shrink-0 rounded-md bg-superficie object-cover sm:block"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{a.titulo}</span>
                        <span className="block text-[13px] text-secundario">
                          {[a.assunto, a.duracaoMinutos ? `${a.duracaoMinutos} min` : null]
                            .filter(Boolean)
                            .join(" · ") || "Aula"}
                        </span>
                      </span>
                      <span className={`shrink-0 text-[13px] font-medium ${vista ? "text-acerto" : "text-secundario"}`}>
                        {vista ? "✓ Assistida" : "Não assistida"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Cartao>
        </section>
      ))}
    </div>
  );
}
