import { type Prisma, prisma } from "@app/db";
import { MAX_QUESTOES_SIMULADO, ROTULO_ORDEM, ROTULO_PUBLICACAO, ROTULO_STATUS } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Cartao, Selo } from "@/components/ui";
import { achatar, montarArvore } from "@/lib/arvore";
import { autoresDaEquipe, compiladosDoTipo } from "@/lib/compilados";
import { rotuloOrigem } from "@/lib/rotulos";
import { exigirEquipe } from "@/lib/sessao";
import { SeletorAutor } from "../../../../autoria/seletor";
import { FormSimulado } from "../../../form-simulado";
import {
  AcoesSimulado,
  BotaoAdicionar,
  DeCompilado,
  GerarPorRegra,
  ListaQuestoesSimulado,
  OrdenarQuestoes,
} from "./montador";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

const POR_PAGINA = 15;
const filtrosSchema = z.object({
  disciplina: z.uuid().optional().catch(undefined),
  busca: z.string().trim().max(100).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

const origemSelect = {
  ondeCaiu: true,
} as const;

async function buscar(concursoId: string, simuladoId: string) {
  if (!z.uuid().safeParse(concursoId).success || !z.uuid().safeParse(simuladoId).success) return null;
  return prisma.simulado.findUnique({
    // O simulado precisa ser deste concurso: URL trocada à mão vira 404.
    where: { id: simuladoId, concursoId },
    select: {
      id: true,
      titulo: true,
      descricao: true,
      tempoMinutos: true,
      ordemAluno: true,
      status: true,
      autorId: true,
      concurso: {
        select: {
          id: true,
          nome: true,
          disciplinas: {
            orderBy: { ordem: "asc" },
            select: {
              disciplina: {
                select: { id: true, nome: true, assuntos: { select: { id: true, nome: true, paiId: true } } },
              },
            },
          },
        },
      },
      questoes: {
        orderBy: { ordem: "asc" },
        select: {
          questao: {
            select: {
              id: true,
              numero: true,
              status: true,
              enunciado: true,
              disciplina: { select: { nome: true } },
              ...origemSelect,
            },
          },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/concursos/[id]/simulados/[simuladoId]">) {
  await exigirEquipe();
  const { id, simuladoId } = await params;
  const s = await buscar(id, simuladoId);
  return { title: s ? `${s.titulo} · ${s.concurso.nome}` : "Simulado" };
}

export default async function MontarSimulado({
  params,
  searchParams,
}: PageProps<"/admin/concursos/[id]/simulados/[simuladoId]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  const usuario = await exigirEquipe();
  const [{ id, simuladoId }, brutos] = await Promise.all([params, searchParams]);
  const [s, compilados, autores] = await Promise.all([
    buscar(id, simuladoId),
    compiladosDoTipo("QUESTOES"),
    autoresDaEquipe(),
  ]);
  if (!s) notFound();

  const disciplinas = s.concurso.disciplinas.map((d) => d.disciplina);
  const idsDoEdital = disciplinas.map((d) => d.id);
  const f = filtrosSchema.parse({
    disciplina: brutos.disciplina,
    busca: brutos.busca || undefined,
    pagina: brutos.pagina ?? 1,
  });
  const disciplinaFiltro = f.disciplina && idsDoEdital.includes(f.disciplina) ? f.disciplina : undefined;

  // Banco de questões: só publicadas, das disciplinas do edital.
  const ondeBanco: Prisma.QuestaoWhereInput = {
    status: "PUBLICADA",
    disciplinaId: disciplinaFiltro ?? { in: idsDoEdital },
    ...(f.busca
      ? /^\d+$/.test(f.busca)
        ? { numero: Number(f.busca) }
        : { enunciado: { contains: f.busca, mode: "insensitive" as const } }
      : {}),
  };

  const [resultados, totalBanco, disponiveis] = await Promise.all([
    prisma.questao.findMany({
      where: ondeBanco,
      orderBy: { numero: "desc" },
      skip: (f.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        numero: true,
        enunciado: true,
        disciplina: { select: { nome: true } },
        _count: { select: { simulados: true } },
        ...origemSelect,
      },
    }),
    prisma.questao.count({ where: ondeBanco }),
    prisma.questao.groupBy({
      by: ["disciplinaId"],
      where: { status: "PUBLICADA", disciplinaId: { in: idsDoEdital }, simulados: { none: { simuladoId: s.id } } },
      _count: { _all: true },
    }),
  ]);

  const noSimulado = new Set(s.questoes.map((q) => q.questao.id));
  const paginas = Math.max(1, Math.ceil(totalBanco / POR_PAGINA));
  const publicado = s.status === "PUBLICADO";
  const base = `/admin/concursos/${s.concurso.id}/simulados/${s.id}` as const;
  const linkPagina = (pagina: number) => {
    const p = new URLSearchParams();
    if (disciplinaFiltro) p.set("disciplina", disciplinaFiltro);
    if (f.busca) p.set("busca", f.busca);
    p.set("pagina", String(pagina));
    return `${base}?${p.toString()}#banco` as const;
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/admin/concursos/${s.concurso.id}`}
            className="text-sm font-medium text-foco hover:text-foco-escuro"
          >
            ← {s.concurso.nome}
          </Link>
          <header className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{s.titulo}</h1>
            <Selo tom={publicado ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[s.status]}</Selo>
          </header>
          <p className="mt-1 text-secundario">
            {s.questoes.length} de até {MAX_QUESTOES_SIMULADO} questões
            {s.tempoMinutos ? ` · ${s.tempoMinutos} minutos` : " · sem limite de tempo"} · ordem para o aluno:{" "}
            {ROTULO_ORDEM[s.ordemAluno].toLowerCase()}
          </p>
          <p className="mt-1.5">
            <SeletorAutor
              tipo="SIMULADO"
              id={s.id}
              autorId={s.autorId}
              autores={autores}
              podeTrocar={usuario.papel === "ADMIN"}
            />
          </p>
        </div>
        <AcoesSimulado simuladoId={s.id} publicado={publicado} vazio={s.questoes.length === 0} />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
            Questões do simulado ({s.questoes.length})
          </h2>
          {s.questoes.length > 1 ? <OrdenarQuestoes simuladoId={s.id} /> : null}
          <ListaQuestoesSimulado
            simuladoId={s.id}
            itens={s.questoes.map(({ questao: q }) => ({
              questaoId: q.id,
              numero: q.numero,
              foraDoAr: q.status === "PUBLICADA" ? undefined : ROTULO_STATUS[q.status],
              disciplina: q.disciplina.nome,
              origem: rotuloOrigem(q),
              enunciado: q.enunciado,
            }))}
          />
        </Cartao>

        <div className="flex flex-col gap-6">
          <Cartao>
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
              Trazer de um compilado
            </h2>
            <DeCompilado
              simuladoId={s.id}
              compilados={compilados.filter((c) => c.total > 0).map(({ id, titulo, total }) => ({ id, titulo, total }))}
            />
          </Cartao>
          <Cartao>
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
              Sortear por disciplina
            </h2>
            <GerarPorRegra
              simuladoId={s.id}
              noSimulado={s.questoes.length}
              disciplinas={disciplinas.map((d) => ({
                id: d.id,
                nome: d.nome,
                disponiveis: disponiveis.find((g) => g.disciplinaId === d.id)?._count._all ?? 0,
                assuntos: achatar(montarArvore(d.assuntos)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel })),
              }))}
            />
          </Cartao>

          <Cartao id="banco">
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
              Escolher no banco
            </h2>
            <search className="border-b border-borda px-5 py-4 sm:px-6">
              <form action={base} className="flex flex-wrap items-end gap-3">
                <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
                  Busca
                  <input
                    name="busca"
                    defaultValue={f.busca}
                    placeholder="Trecho do enunciado ou número"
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
                  className="min-h-10 rounded-lg border border-borda-forte bg-cartao px-4 text-sm font-semibold hover:bg-hover"
                >
                  Buscar
                </button>
              </form>
            </search>
            {resultados.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="font-semibold">Nenhuma questão publicada encontrada</p>
                <p className="mx-auto mt-1 max-w-md text-secundario">
                  {f.busca || disciplinaFiltro
                    ? "Tente outra busca."
                    : "Publique questões das disciplinas deste concurso no banco de questões."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-borda">
                {resultados.map((q) => (
                  <li key={q.id} className="flex items-start gap-3 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[13px] text-secundario">
                        <span className="font-semibold text-tinta">Q {q.numero}</span>
                        <span>{q.disciplina.nome}</span>
                        <span>{rotuloOrigem(q)}</span>
                        {q._count.simulados > 0 ? (
                          <span>
                            em {q._count.simulados} {q._count.simulados === 1 ? "simulado" : "simulados"}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 font-serif text-[15px] leading-relaxed">{q.enunciado}</p>
                    </div>
                    <div className="shrink-0">
                      {noSimulado.has(q.id) ? (
                        <span className="inline-flex min-h-9 items-center px-2 text-sm text-secundario">
                          Já está aqui
                        </span>
                      ) : (
                        <BotaoAdicionar simuladoId={s.id} questaoId={q.id} />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {paginas > 1 ? (
              <nav
                aria-label="Páginas do banco"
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

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Dados do simulado</h2>
        <FormSimulado
          concursoId={s.concurso.id}
          simulado={{
            id: s.id,
            titulo: s.titulo,
            descricao: s.descricao ?? "",
            tempoMinutos: s.tempoMinutos,
            ordemAluno: s.ordemAluno,
          }}
        />
      </Cartao>
    </div>
  );
}
