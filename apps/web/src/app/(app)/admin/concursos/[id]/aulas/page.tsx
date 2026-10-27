import { type Prisma, prisma } from "@app/db";
import { MAX_AULAS_CURSO } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { BotaoAdicionarAula, ListaCurso } from "./montador-curso";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

const POR_PAGINA = 20;
const filtrosSchema = z.object({
  disciplina: z.uuid().optional().catch(undefined),
  busca: z.string().trim().max(100).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.concurso.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      disciplinas: { orderBy: { ordem: "asc" }, select: { disciplina: { select: { id: true, nome: true } } } },
      aulas: {
        orderBy: { ordem: "asc" },
        select: {
          aula: {
            select: {
              id: true,
              titulo: true,
              status: true,
              disciplinaId: true,
              duracaoMinutos: true,
              assunto: { select: { nome: true } },
            },
          },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/concursos/[id]/aulas">) {
  await exigirAdmin();
  const c = await buscar((await params).id);
  return { title: c ? `Curso · ${c.nome}` : "Curso" };
}

const detalhe = (a: { assunto: { nome: string } | null; duracaoMinutos: number | null }) =>
  [a.assunto?.nome ?? "Sem assunto", a.duracaoMinutos ? `${a.duracaoMinutos} min` : null].filter(Boolean).join(" · ");

export default async function MontarCurso({ params, searchParams }: PageProps<"/admin/concursos/[id]/aulas">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const [{ id }, brutos] = await Promise.all([params, searchParams]);
  const c = await buscar(id);
  if (!c) notFound();

  const disciplinas = c.disciplinas.map((d) => d.disciplina);
  const idsDoEdital = disciplinas.map((d) => d.id);
  const f = filtrosSchema.parse({
    disciplina: brutos.disciplina,
    busca: brutos.busca || undefined,
    pagina: brutos.pagina ?? 1,
  });
  const disciplinaFiltro = f.disciplina && idsDoEdital.includes(f.disciplina) ? f.disciplina : undefined;
  const noCurso = new Set(c.aulas.map((a) => a.aula.id));

  // Banco: só aulas publicadas das disciplinas do edital que ainda não estão no curso.
  const ondeBanco: Prisma.AulaWhereInput = {
    status: "PUBLICADO",
    disciplinaId: disciplinaFiltro ?? { in: idsDoEdital },
    cursos: { none: { concursoId: c.id } },
    ...(f.busca ? { titulo: { contains: f.busca, mode: "insensitive" as const } } : {}),
  };
  const [banco, totalBanco] = await Promise.all([
    prisma.aula.findMany({
      where: ondeBanco,
      orderBy: [{ disciplina: { nome: "asc" } }, { titulo: "asc" }],
      skip: (f.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        titulo: true,
        duracaoMinutos: true,
        disciplina: { select: { nome: true } },
        assunto: { select: { nome: true } },
      },
    }),
    prisma.aula.count({ where: ondeBanco }),
  ]);

  // Agrupado por disciplina, na ordem do edital (é como o aluno vê).
  const grupos = disciplinas
    .map((d) => ({
      disciplina: d.nome,
      aulas: c.aulas
        .filter(({ aula }) => aula.disciplinaId === d.id)
        .map(({ aula }) => ({
          aulaId: aula.id,
          titulo: aula.titulo,
          detalhe: detalhe(aula),
          rascunho: aula.status !== "PUBLICADO",
        })),
    }))
    .filter((g) => g.aulas.length > 0);
  // Aula de disciplina que saiu do edital: continua no curso, mas o aluno não vê. Mostra à parte.
  const foraDoEdital = c.aulas.filter(({ aula }) => !idsDoEdital.includes(aula.disciplinaId));
  if (foraDoEdital.length > 0) {
    grupos.push({
      disciplina: "Fora do edital (o aluno não vê)",
      aulas: foraDoEdital.map(({ aula }) => ({
        aulaId: aula.id,
        titulo: aula.titulo,
        detalhe: detalhe(aula),
        rascunho: aula.status !== "PUBLICADO",
      })),
    });
  }

  const paginas = Math.max(1, Math.ceil(totalBanco / POR_PAGINA));
  const base = `/admin/concursos/${c.id}/aulas` as const;
  const linkPagina = (pagina: number) => {
    const p = new URLSearchParams();
    if (disciplinaFiltro) p.set("disciplina", disciplinaFiltro);
    if (f.busca) p.set("busca", f.busca);
    p.set("pagina", String(pagina));
    return `${base}?${p.toString()}#banco` as const;
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href={`/admin/concursos/${c.id}`} className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← {c.nome}
        </Link>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.025em]">Curso: {c.nome}</h1>
        <p className="mt-1 text-secundario">
          {c.aulas.length} de até {MAX_AULAS_CURSO} aulas. O aluno vê o curso quando o concurso está publicado.
        </p>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
            Aulas do curso ({c.aulas.length})
          </h2>
          <ListaCurso concursoId={c.id} grupos={grupos} />
        </Cartao>

        <Cartao id="banco">
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
            Escolher no banco de aulas
          </h2>
          <search className="border-b border-borda px-5 py-4 sm:px-6">
            <form action={base} className="flex flex-wrap items-end gap-3">
              <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
                Busca
                <input
                  name="busca"
                  defaultValue={f.busca}
                  placeholder="Trecho do título"
                  className="min-h-10 min-w-48 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                Disciplina
                <select
                  name="disciplina"
                  defaultValue={disciplinaFiltro ?? ""}
                  className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
                >
                  <option value="">Todas do edital</option>
                  {disciplinas.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nome}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-4 text-sm font-semibold hover:bg-[#eef2f7]"
              >
                Buscar
              </button>
            </form>
          </search>
          {banco.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <p className="font-semibold">Nenhuma aula disponível</p>
              <p className="mx-auto mt-1 max-w-md text-secundario">
                {f.busca || disciplinaFiltro ? (
                  "Tente outra busca."
                ) : (
                  <>
                    Todas as aulas publicadas do edital já estão no curso, ou ainda não há aulas.{" "}
                    <Link href="/admin/aulas/nova" className="font-medium text-foco">
                      Cadastrar aula
                    </Link>
                  </>
                )}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-borda">
              {banco.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3 sm:px-6">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{a.titulo}</p>
                    <p className="text-[13px] text-secundario">
                      {a.disciplina.nome} · {detalhe(a)}
                    </p>
                  </div>
                  {noCurso.has(a.id) ? null : <BotaoAdicionarAula concursoId={c.id} aulaId={a.id} />}
                </li>
              ))}
            </ul>
          )}
          {paginas > 1 ? (
            <nav
              aria-label="Páginas do banco de aulas"
              className="flex items-center justify-between gap-3 border-t border-borda px-5 py-3 text-sm sm:px-6"
            >
              {f.pagina > 1 ? (
                <Link href={linkPagina(f.pagina - 1)} className="font-medium text-foco">
                  ← Anteriores
                </Link>
              ) : (
                <span />
              )}
              <span className="text-secundario">
                Página {f.pagina} de {paginas}
              </span>
              {f.pagina < paginas ? (
                <Link href={linkPagina(f.pagina + 1)} className="font-medium text-foco">
                  Próximas →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </Cartao>
      </div>
    </div>
  );
}
