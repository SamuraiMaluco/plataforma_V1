import { prisma } from "@app/db";
import { LIMITE_CARACTERES_NOTA } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Autoria } from "@/components/autoria";
import { SetaVoltar } from "@/components/seta-voltar";
import { Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerCurso } from "@/lib/acesso";
import { achatar, montarArvore } from "@/lib/arvore";
import { autorDe, SELECT_AUTOR } from "@/lib/autoria";
import { assuntosDaDisciplina } from "@/lib/catalogo";
import { assistidasDoAluno, cursoParaPrevia, cursoPublicado } from "@/lib/cursos";
import { exigirUsuario } from "@/lib/sessao";
import { EditorNota } from "../../../../anotacoes/[disciplinaId]/editor-nota";
import { ConteudoCurso } from "./conteudo-curso";
import { BotaoAssistida, NovaAnotacaoDaAula } from "./controles";
import { PlayerAula } from "./player";

export const instant = false;

const tamanho = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} KB`;

/**
 * A aula só existe para o aluno dentro de um curso publicado que a contém.
 * A administração também vê a de curso em rascunho (prévia "Ver como aluno").
 */
async function localizar(concursoId: string, aulaId: string, previa = false) {
  if (!z.uuid().safeParse(concursoId).success || !z.uuid().safeParse(aulaId).success) return null;
  const curso = (await cursoPublicado(concursoId)) ?? (previa ? await cursoParaPrevia(concursoId) : null);
  const indice = curso?.aulas.findIndex((a) => a.id === aulaId) ?? -1;
  if (!curso || indice < 0) return null;
  return { curso, indice, aula: curso.aulas[indice] as (typeof curso.aulas)[number] };
}

export async function generateMetadata({ params }: PageProps<"/cursos/[id]/aulas/[aulaId]">) {
  await exigirUsuario();
  const { id, aulaId } = await params;
  const l = await localizar(id, aulaId);
  return { title: l ? l.aula.titulo : "Aula" };
}

export default async function PaginaAula({ params, searchParams }: PageProps<"/cursos/[id]/aulas/[aulaId]">) {
  const usuario = await exigirUsuario();
  const [{ id, aulaId }, busca, acesso] = await Promise.all([
    params,
    searchParams,
    acessoDoAluno(usuario.id, usuario.papel),
  ]);
  const l = await localizar(id, aulaId, acesso.admin);
  // Curso que o aluno não tem: a aula "não existe" para ele (o catálogo mostra o que vem no curso).
  if (!l || !podeVerCurso(acesso, l.curso.id)) notFound();
  const { curso, indice, aula } = l;

  const notaId = typeof busca.nota === "string" ? busca.nota : undefined;
  if (notaId && !z.uuid().safeParse(notaId).success) notFound();

  const [detalhe, assistidas, notas, assuntos] = await Promise.all([
    // Descrição e material vêm frescos (o PDF pode ter acabado de ser trocado).
    prisma.aula.findFirst({
      where: { id: aula.id, status: "PUBLICADO" },
      select: { descricao: true, materialNome: true, materialBytes: true, autor: SELECT_AUTOR },
    }),
    // Todas as aulas do curso: marca a atual e alimenta o índice do curso ao lado.
    assistidasDoAluno(
      usuario.id,
      curso.aulas.map((a) => a.id),
    ),
    // Só as do próprio aluno, desta aula.
    prisma.nota.findMany({
      where: { usuarioId: usuario.id, aulaId: aula.id },
      orderBy: { atualizadaEm: "desc" },
      select: { id: true, titulo: true, resumo: true },
    }),
    assuntosDaDisciplina(aula.disciplinaId),
  ]);
  if (!detalhe) notFound();

  // Sem ?nota, abre a anotação mais recente desta aula: o aluno volta e continua escrevendo.
  const abrirId = notaId ?? notas[0]?.id;
  const aberta = abrirId
    ? await prisma.nota.findFirst({
        where: { id: abrirId, usuarioId: usuario.id, aulaId: aula.id },
        select: { id: true, titulo: true, conteudo: true, assuntoId: true, atualizadaEm: true },
      })
    : null;
  // Anotação de outro aluno (ou de outra aula) na URL: 404, como se não existisse.
  if (notaId && !aberta) notFound();

  const base = `/cursos/${curso.id}/aulas/${aula.id}` as const;
  const anterior = curso.aulas[indice - 1];
  const proxima = curso.aulas[indice + 1];
  const praticar = new URLSearchParams({
    disciplina: aula.disciplinaId,
    ...(aula.assuntoId ? { assunto: aula.assuntoId } : {}),
  });

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link
          href={`/cursos/${curso.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          {curso.nome}
        </Link>
        <p className="mt-2 text-[13px] text-secundario">
          {[aula.disciplina, aula.assunto, `Aula ${indice + 1} de ${curso.aulas.length}`].filter(Boolean).join(" · ")}
        </p>
        <h1 className="mt-0.5 text-[30px] font-semibold leading-tight">{aula.titulo}</h1>
        <Autoria autor={autorDe(detalhe.autor)} className="mt-2" />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <PlayerAula videoId={aula.videoId} titulo={aula.titulo} />

          <div className="flex flex-wrap items-center gap-3">
            <BotaoAssistida aulaId={aula.id} assistida={assistidas.has(aula.id)} />
            {detalhe.materialNome ? (
              <a
                href={`/cursos/material-aula/${aula.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-hover"
              >
                Baixar material (PDF, {tamanho(detalhe.materialBytes ?? 0)})
              </a>
            ) : null}
            <Link
              href={`/questoes?${praticar.toString()}`}
              className="inline-flex min-h-11 items-center px-2 font-semibold text-foco hover:text-foco-escuro"
            >
              Praticar questões {aula.assunto ? `de ${aula.assunto}` : `de ${aula.disciplina}`}
            </Link>
          </div>

          {detalhe.descricao ? (
            <Cartao className="px-5 py-4">
              <h2 className="text-[15px] font-semibold text-apoio">Sobre esta aula</h2>
              <p className="mt-1.5 whitespace-pre-line">{detalhe.descricao}</p>
            </Cartao>
          ) : null}

          <nav aria-label="Outras aulas do curso" className="flex flex-wrap justify-between gap-3 text-sm">
            {anterior ? (
              <Link
                href={`/cursos/${curso.id}/aulas/${anterior.id}`}
                className="inline-flex items-center gap-1 font-medium text-foco hover:text-foco-escuro"
              >
                <SetaVoltar />
                {anterior.titulo}
              </Link>
            ) : (
              <span />
            )}
            {proxima ? (
              <Link
                href={`/cursos/${curso.id}/aulas/${proxima.id}`}
                className="font-medium text-foco hover:text-foco-escuro"
              >
                Próxima: {proxima.titulo}
              </Link>
            ) : null}
          </nav>
        </div>

        <aside aria-label="Anotações e conteúdo do curso" className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-6">
          <Cartao className="flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold">Suas anotações desta aula</h2>
              {aberta ? <NovaAnotacaoDaAula aulaId={aula.id} base={base} discreto /> : null}
            </div>
            {notas.length > 1 ? (
              <nav aria-label="Anotações desta aula" className="flex flex-wrap gap-1.5">
                {notas.map((n) => (
                  <Link
                    key={n.id}
                    href={`${base}?nota=${n.id}`}
                    scroll={false}
                    aria-current={aberta?.id === n.id ? "page" : undefined}
                    className={`max-w-full truncate rounded-full border px-3 py-1 text-[13px] ${
                      aberta?.id === n.id
                        ? "border-foco bg-foco-claro text-foco"
                        : "border-borda-forte hover:bg-superficie"
                    }`}
                  >
                    {n.titulo}
                  </Link>
                ))}
              </nav>
            ) : null}
            {aberta ? (
              <EditorNota
                key={aberta.id}
                caderno={aula.disciplinaId}
                aoApagar={base}
                assuntos={achatar(montarArvore(assuntos)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel }))}
                nota={{
                  id: aberta.id,
                  titulo: aberta.titulo,
                  conteudo: aberta.conteudo,
                  assuntoId: aberta.assuntoId,
                  atualizadaEm: aberta.atualizadaEm.toISOString(),
                }}
              />
            ) : (
              <div className="py-6 text-center">
                <p className="mx-auto max-w-sm text-secundario">
                  Anote o essencial enquanto assiste: uma regra, um macete, uma pegadinha. Até{" "}
                  {LIMITE_CARACTERES_NOTA.toLocaleString("pt-BR")} caracteres por anotação; ela também aparece em
                  Anotações, na matéria {aula.disciplina}.
                </p>
                <div className="mt-4">
                  <NovaAnotacaoDaAula aulaId={aula.id} base={base} />
                </div>
              </div>
            )}
          </Cartao>
          <ConteudoCurso cursoId={curso.id} aulas={curso.aulas} atualId={aula.id} assistidas={assistidas} />
        </aside>
      </div>
    </div>
  );
}
