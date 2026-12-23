import { prisma } from "@app/db";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { Autoria } from "@/components/autoria";
import { ListaAnotacoes } from "@/components/lista-anotacoes";
import { SetaVoltar } from "@/components/seta-voltar";
import { Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerCurso, podeVerDisciplina } from "@/lib/acesso";
import { anotacoesDoAluno } from "@/lib/anotacoes";
import { autorDe, SELECT_AUTOR } from "@/lib/autoria";
import { assistidasDoAluno, aulasPorModulo, cursoParaPrevia, cursoPublicado, miniatura, progresso } from "@/lib/cursos";
import { exigirUsuario } from "@/lib/sessao";

export const instant = false;

const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Sao_Paulo" });
const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`;

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.concurso.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      descricao: true,
      status: true,
      precoCentavos: true,
      autor: SELECT_AUTOR,
      disciplinas: { orderBy: { ordem: "asc" }, select: { disciplina: { select: { id: true, nome: true } } } },
      materiais: {
        orderBy: { ordem: "asc" },
        select: { id: true, titulo: true, bytes: true, disciplinaId: true, moduloId: true },
      },
      modulos: { orderBy: { ordem: "asc" }, select: { id: true, titulo: true } },
      simulados: {
        where: { status: "PUBLICADO", questoes: { some: {} } },
        orderBy: { criadoEm: "asc" },
        select: { id: true, titulo: true, tempoMinutos: true, _count: { select: { questoes: true } } },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/cursos/[id]">) {
  await exigirUsuario();
  const c = await buscar((await params).id);
  return { title: c?.nome ?? "Curso" };
}

export default async function PaginaCurso({ params }: PageProps<"/cursos/[id]">) {
  const usuario = await exigirUsuario();
  const [{ id }, acesso] = await Promise.all([params, acessoDoAluno(usuario.id, usuario.papel)]);
  const c = await buscar(id);
  if (!c || (c.status !== "PUBLICADO" && !acesso.admin)) notFound();
  if (!podeVerCurso(acesso, c.id)) {
    // Ainda não tem: se está à venda, vai para o catálogo com ele em destaque.
    if (c.precoCentavos !== null) redirect(`/cursos/catalogo?quero=${c.id}`);
    notFound();
  }

  const disciplinaIds = c.disciplinas.map((d) => d.disciplina.id);
  const [curso, matricula, publicadas, minhas] = await Promise.all([
    // Rascunho só chega aqui para a administração: mostra a prévia do que o aluno verá.
    c.status === "PUBLICADO" ? cursoPublicado(c.id) : cursoParaPrevia(c.id),
    prisma.matricula.findUnique({
      where: { usuarioId_concursoId: { usuarioId: usuario.id, concursoId: c.id } },
      select: { expiraEm: true },
    }),
    prisma.questao.groupBy({
      by: ["disciplinaId"],
      where: { status: "PUBLICADA", disciplinaId: { in: disciplinaIds } },
      _count: { _all: true },
    }),
    // Questões diferentes que o aluno já respondeu, por matéria.
    prisma.$queryRaw<{ disciplinaId: string; feitas: bigint }[]>`
      SELECT q."disciplinaId", count(DISTINCT r."questaoId") AS feitas
      FROM respostas r JOIN questoes q ON q.id = r."questaoId"
      WHERE r."usuarioId" = ${usuario.id} AND q.status = 'PUBLICADA'
      GROUP BY q."disciplinaId"`,
  ]);
  const aulas = curso?.aulas ?? [];
  const assistidas = await assistidasDoAluno(
    usuario.id,
    aulas.map((a) => a.id),
  );
  const p = curso ? progresso(curso, assistidas) : null;
  // Anotações deste curso: das matérias dele ou feitas nas aulas dele. Ninguém
  // arquiva nada: elas aparecem aqui pelo lugar onde foram feitas.
  const notas = await anotacoesDoAluno(usuario.id, {
    OR: [{ disciplinaId: { in: disciplinaIds } }, { aulaId: { in: aulas.map((a) => a.id) } }],
  });

  // Aulas agrupadas por módulo (já vêm na ordem do curso).
  const gruposAulas = aulasPorModulo(aulas);
  // Materiais: os do curso inteiro primeiro, depois os de cada módulo (na ordem
  // do curso). Materiais antigos, sem módulo mas com matéria, vêm pela matéria.
  const nomeMateria = new Map(c.disciplinas.map((d) => [d.disciplina.id, d.disciplina.nome]));
  const gruposMateriais = [
    { id: "curso", titulo: "Curso inteiro", itens: c.materiais.filter((m) => !m.moduloId && !m.disciplinaId) },
    ...c.modulos.map((mod) => ({
      id: mod.id,
      titulo: mod.titulo,
      itens: c.materiais.filter((m) => m.moduloId === mod.id),
    })),
    ...c.disciplinas.map((d) => ({
      id: `materia-${d.disciplina.id}`,
      titulo: d.disciplina.nome,
      itens: c.materiais.filter((m) => !m.moduloId && m.disciplinaId === d.disciplina.id),
    })),
    {
      id: "outros",
      titulo: "Outros materiais",
      itens: c.materiais.filter((m) => !m.moduloId && m.disciplinaId && !nomeMateria.has(m.disciplinaId)),
    },
  ].filter((g) => g.itens.length > 0);
  const materias = c.disciplinas
    .map((d) => ({
      ...d.disciplina,
      total: publicadas.find((x) => x.disciplinaId === d.disciplina.id)?._count._all ?? 0,
      feitas: Number(minhas.find((x) => x.disciplinaId === d.disciplina.id)?.feitas ?? 0),
    }))
    .filter((m) => m.total > 0);

  const secoes = [
    aulas.length ? { id: "aulas", rotulo: `Aulas (${aulas.length})` } : null,
    c.materiais.length ? { id: "materiais", rotulo: `Materiais (${c.materiais.length})` } : null,
    c.simulados.length ? { id: "simulados", rotulo: `Simulados (${c.simulados.length})` } : null,
    materias.length ? { id: "questoes", rotulo: "Questões" } : null,
    { id: "anotacoes", rotulo: `Minhas anotações (${notas.length})` },
  ].filter((s): s is { id: string; rotulo: string } => s !== null);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href="/cursos"
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          Cursos
        </Link>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-[-0.025em]">{c.nome}</h1>
        <Autoria autor={autorDe(c.autor)} className="mt-2" />
        <p className="mt-1 text-secundario">
          {matricula?.expiraEm
            ? `Acesso até ${dia.format(matricula.expiraEm)}`
            : matricula
              ? "Acesso vitalício"
              : "Visão do admin"}
          {p?.proxima ? (
            <>
              {" · "}
              <Link href={`/cursos/${c.id}/aulas/${p.proxima.id}`} className="font-semibold text-foco">
                {p.feitas === 0 ? "Começar pela primeira aula" : "Continuar de onde parei"}
              </Link>
            </>
          ) : null}
        </p>
        {secoes.length > 1 ? (
          <nav aria-label="Partes do curso" className="mt-4 flex flex-wrap gap-2 text-sm">
            {secoes.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="rounded-full border border-borda-forte px-3 py-1 hover:bg-cartao"
              >
                {s.rotulo}
              </a>
            ))}
          </nav>
        ) : null}
      </div>

      {secoes.length === 1 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">O conteúdo deste curso está sendo preparado</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Assim que a equipe publicar as aulas, os materiais e as questões, eles aparecem aqui.
          </p>
        </Cartao>
      ) : null}

      {aulas.length ? (
        <section id="aulas" aria-labelledby="titulo-aulas" className="scroll-mt-6">
          <h2 id="titulo-aulas" className="text-[20px] font-semibold">
            Aulas{" "}
            <span className="text-sm font-normal text-secundario">
              {p?.feitas} de {p?.total} assistidas
            </span>
          </h2>
          <div className="mt-3 flex flex-col gap-4">
            {gruposAulas.map((g) => (
              <div key={g.id}>
                <h3 className="text-[15px] font-semibold text-apoio">{g.titulo}</h3>
                <Cartao className="mt-2">
                  <ol className="divide-y divide-borda">
                    {g.aulas.map((a) => {
                      const vista = assistidas.has(a.id);
                      return (
                        <li key={a.id}>
                          <Link
                            href={`/cursos/${c.id}/aulas/${a.id}`}
                            className="flex items-center gap-4 px-4 py-3 hover:bg-superficie sm:px-5"
                          >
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
                                {[a.assunto ?? a.disciplina, a.duracaoMinutos ? `${a.duracaoMinutos} min` : null]
                                  .filter(Boolean)
                                  .join(" · ") || "Aula"}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 text-[13px] font-medium ${vista ? "text-acerto" : "text-secundario"}`}
                            >
                              {vista ? "✓ Assistida" : "Não assistida"}
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ol>
                </Cartao>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {gruposMateriais.length ? (
        <section id="materiais" aria-labelledby="titulo-materiais" className="scroll-mt-6">
          <h2 id="titulo-materiais" className="text-[20px] font-semibold">
            Materiais
          </h2>
          <Cartao className="mt-3">
            {gruposMateriais.map((g) => (
              <div key={g.id} className="border-b border-borda last:border-b-0">
                <h3 className="bg-superficie px-5 py-2 text-[15px] font-semibold text-apoio sm:px-6">{g.titulo}</h3>
                <ul className="divide-y divide-borda">
                  {g.itens.map((m) => (
                    <li key={m.id}>
                      <a
                        href={`/cursos/material/${m.id}`}
                        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-superficie sm:px-6"
                      >
                        <span className="font-medium">{m.titulo}</span>
                        <span className="shrink-0 text-[13px] text-foco">Baixar PDF ({tamanho(m.bytes)})</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </Cartao>
        </section>
      ) : null}

      {c.simulados.length ? (
        <section id="simulados" aria-labelledby="titulo-simulados" className="scroll-mt-6">
          <h2 id="titulo-simulados" className="text-[20px] font-semibold">
            Simulados
          </h2>
          <Cartao className="mt-3">
            <ul className="divide-y divide-borda">
              {c.simulados.map((s) => (
                <li key={s.id}>
                  <Link
                    href={`/simulados/${s.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-superficie sm:px-6"
                  >
                    <span>
                      <span className="block font-medium">{s.titulo}</span>
                      <span className="block text-[13px] text-secundario">
                        {s._count.questoes} questões
                        {s.tempoMinutos ? ` · ${s.tempoMinutos} min` : " · sem limite de tempo"}
                      </span>
                    </span>
                    <span className="text-sm font-semibold text-foco">Abrir</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      ) : null}

      {materias.length ? (
        <section id="questoes" aria-labelledby="titulo-questoes" className="scroll-mt-6">
          <h2 id="titulo-questoes" className="text-[20px] font-semibold">
            Questões por matéria
          </h2>
          <Cartao className="mt-3">
            <ul className="divide-y divide-borda">
              {materias.map((m) => {
                const pct = Math.min(100, Math.round((m.feitas / m.total) * 100));
                return (
                  <li key={m.id}>
                    <Link
                      href={`/questoes?concurso=${c.id}&disciplina=${m.id}`}
                      className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 px-5 py-3.5 hover:bg-superficie sm:grid-cols-[1fr_200px_auto] sm:items-center sm:px-6"
                    >
                      <span className="font-medium">{m.nome}</span>
                      <span>
                        <span className="flex justify-between text-[12px] text-secundario">
                          <span>Resolvidas</span>
                          <span className="tabular-nums">
                            {m.feitas} de {m.total}
                          </span>
                        </span>
                        {/* biome-ignore lint/a11y/useSemanticElements: <meter> nativo não aceita o visual da barra fina. */}
                        <span
                          role="meter"
                          aria-label={`Questões resolvidas em ${m.nome}`}
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="mt-1 block h-1.5 overflow-hidden rounded-full bg-trilho"
                        >
                          <span className="block h-full rounded-full bg-foco" style={{ width: `${pct}%` }} />
                        </span>
                      </span>
                      <span className="text-sm font-semibold text-foco">Praticar</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Cartao>
          <p className="mt-2 text-sm">
            <Link href={`/questoes?concurso=${c.id}`} className="font-medium text-foco">
              Praticar todas as matérias do curso
            </Link>
          </p>
        </section>
      ) : null}

      <section id="anotacoes" aria-labelledby="titulo-anotacoes" className="scroll-mt-6">
        <h2 id="titulo-anotacoes" className="text-[20px] font-semibold">
          Minhas anotações
        </h2>
        {notas.length === 0 ? (
          <Cartao className="mt-3 px-6 py-6">
            <p className="text-secundario">
              Anote enquanto assiste às aulas ou estuda uma matéria. Suas anotações deste curso aparecem aqui sozinhas,
              organizadas por matéria.
            </p>
          </Cartao>
        ) : (
          <div className="mt-3 flex flex-col gap-4">
            {c.disciplinas
              .map((d) => ({ ...d.disciplina, notas: notas.filter((n) => n.disciplina.id === d.disciplina.id) }))
              .filter((g) => g.notas.length > 0)
              .map((g) => (
                <div key={g.id}>
                  <h3 className="text-[15px] font-semibold text-apoio">{g.nome}</h3>
                  <Cartao className="mt-2">
                    <ListaAnotacoes
                      notas={g.notas}
                      comMateria={false}
                      curso={{ id: c.id, aulas: new Set(aulas.map((a) => a.id)) }}
                    />
                  </Cartao>
                </div>
              ))}
          </div>
        )}
        {/* Anotação nova numa matéria do curso (as das aulas nascem na própria aula). */}
        {c.disciplinas.some((d) => podeVerDisciplina(acesso, d.disciplina.id)) ? (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span className="text-secundario">Nova anotação em:</span>
            {c.disciplinas.map((d) => (
              <Link key={d.disciplina.id} href={`/anotacoes/${d.disciplina.id}`} className="font-medium text-foco">
                {d.disciplina.nome}
              </Link>
            ))}
          </p>
        ) : null}
      </section>
    </div>
  );
}
