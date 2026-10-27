import "server-only";
import { prisma } from "@app/db";
import { cacheLife, cacheTag } from "next/cache";
import { ETIQUETA_CATALOGO } from "./catalogo";

// Estrutura dos cursos (igual para todos os alunos): fica em cache no servidor.
// Toda gravação do admin passa por gravar() e limpa a etiqueta "catalogo".
//
// O aluno só vê: concurso publicado, aula publicada, de disciplina do edital.
// Ordem: disciplinas na ordem do edital; dentro de cada uma, a ordem do curso.

export type AulaDoCurso = {
  id: string;
  titulo: string;
  videoId: string;
  duracaoMinutos: number | null;
  disciplinaId: string;
  disciplina: string;
  assuntoId: string | null;
  assunto: string | null;
};

export type Curso = { id: string; nome: string; aulas: AulaDoCurso[] };

async function montar(concursoId?: string): Promise<Curso[]> {
  const concursos = await prisma.concurso.findMany({
    where: { status: "PUBLICADO", ...(concursoId ? { id: concursoId } : {}), aulas: { some: {} } },
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      disciplinas: { orderBy: { ordem: "asc" }, select: { disciplinaId: true } },
      aulas: {
        where: { aula: { status: "PUBLICADO" } },
        orderBy: { ordem: "asc" },
        select: {
          aula: {
            select: {
              id: true,
              titulo: true,
              videoId: true,
              duracaoMinutos: true,
              disciplinaId: true,
              disciplina: { select: { nome: true } },
              assuntoId: true,
              assunto: { select: { nome: true } },
            },
          },
        },
      },
    },
  });
  return concursos
    .map((c) => {
      const posicao = new Map(c.disciplinas.map((d, i) => [d.disciplinaId, i]));
      const aulas = c.aulas
        .map(({ aula }) => aula)
        .filter((a) => posicao.has(a.disciplinaId))
        // sort é estável: dentro da disciplina fica a ordem do curso.
        .sort((a, b) => (posicao.get(a.disciplinaId) ?? 0) - (posicao.get(b.disciplinaId) ?? 0))
        .map((a) => ({
          id: a.id,
          titulo: a.titulo,
          videoId: a.videoId,
          duracaoMinutos: a.duracaoMinutos,
          disciplinaId: a.disciplinaId,
          disciplina: a.disciplina.nome,
          assuntoId: a.assuntoId,
          assunto: a.assunto?.nome ?? null,
        }));
      return { id: c.id, nome: c.nome, aulas };
    })
    .filter((c) => c.aulas.length > 0);
}

/** Todos os cursos que o aluno pode ver. */
export async function cursosPublicados(): Promise<Curso[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  return montar();
}

/** Um curso, ou null se o aluno não pode vê-lo. */
export async function cursoPublicado(concursoId: string): Promise<Curso | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  return (await montar(concursoId))[0] ?? null;
}

/** Aulas assistidas pelo aluno (dado dele: sempre fresco, nunca em cache). */
export async function assistidasDoAluno(usuarioId: string, aulaIds: string[]): Promise<Set<string>> {
  if (aulaIds.length === 0) return new Set();
  const linhas = await prisma.aulaAssistida.findMany({
    where: { usuarioId, aulaId: { in: aulaIds } },
    select: { aulaId: true },
  });
  return new Set(linhas.map((l) => l.aulaId));
}

/** Progresso de cada curso: x de y, e a próxima aula a assistir (a primeira não assistida). */
export function progresso(curso: Curso, assistidas: Set<string>) {
  const feitas = curso.aulas.filter((a) => assistidas.has(a.id)).length;
  const proxima = curso.aulas.find((a) => !assistidas.has(a.id)) ?? null;
  return { feitas, total: curso.aulas.length, proxima };
}

/** Miniatura pública do vídeo (o YouTube serve; a CSP libera i.ytimg.com). */
export const miniatura = (videoId: string) => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;
