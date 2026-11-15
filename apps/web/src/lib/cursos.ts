import "server-only";
import { prisma } from "@app/db";
import { cacheLife, cacheTag } from "next/cache";
import { ETIQUETA_CATALOGO } from "./catalogo";

// Estrutura dos cursos (igual para todos os alunos): fica em cache no servidor.
// Toda gravação do admin passa por gravar() e limpa a etiqueta "catalogo".
//
// O aluno só vê: concurso publicado, aula publicada (com vídeo).
// Ordem: módulos na ordem do curso; dentro de cada um, a ordem das aulas.
// Aulas antigas sem módulo vêm no fim ("Outras aulas").

export type AulaDoCurso = {
  id: string;
  titulo: string;
  videoId: string;
  duracaoMinutos: number | null;
  disciplinaId: string;
  disciplina: string;
  assuntoId: string | null;
  assunto: string | null;
  moduloId: string | null;
  /** Nome do módulo (null = "Outras aulas"). */
  modulo: string | null;
};

export type Curso = { id: string; nome: string; aulas: AulaDoCurso[] };

async function montar(concursoId?: string, previa = false): Promise<Curso[]> {
  const concursos = await prisma.concurso.findMany({
    where: {
      ...(previa ? {} : { status: "PUBLICADO" as const }),
      ...(concursoId ? { id: concursoId } : {}),
      aulas: { some: {} },
    },
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      aulas: {
        where: { aula: { status: "PUBLICADO", videoId: { not: "" } } },
        orderBy: { ordem: "asc" },
        select: {
          modulo: { select: { id: true, titulo: true, ordem: true } },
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
  const SEM_MODULO = Number.MAX_SAFE_INTEGER;
  return concursos
    .map((c) => {
      const aulas = [...c.aulas]
        // sort é estável: dentro do módulo fica a ordem do curso.
        .sort((a, b) => (a.modulo?.ordem ?? SEM_MODULO) - (b.modulo?.ordem ?? SEM_MODULO))
        .map(({ aula: a, modulo }) => ({
          id: a.id,
          titulo: a.titulo,
          videoId: a.videoId,
          duracaoMinutos: a.duracaoMinutos,
          disciplinaId: a.disciplinaId,
          disciplina: a.disciplina.nome,
          assuntoId: a.assuntoId,
          assunto: a.assunto?.nome ?? null,
          moduloId: modulo?.id ?? null,
          modulo: modulo?.titulo ?? null,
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

/**
 * Prévia para a administração ("Ver como aluno") de um curso ainda em
 * rascunho: as mesmas regras de aula, sem cache e sem exigir o curso publicado.
 */
export async function cursoParaPrevia(concursoId: string): Promise<Curso | null> {
  return (await montar(concursoId, true))[0] ?? null;
}

/** Agrupa as aulas (já em ordem) pelo módulo, para mostrar como pastas. */
export function aulasPorModulo(aulas: AulaDoCurso[]): { id: string; titulo: string; aulas: AulaDoCurso[] }[] {
  const grupos: { id: string; titulo: string; aulas: AulaDoCurso[] }[] = [];
  for (const a of aulas) {
    const id = a.moduloId ?? "outras";
    const ultimo = grupos.at(-1);
    if (ultimo?.id === id) ultimo.aulas.push(a);
    else grupos.push({ id, titulo: a.modulo ?? "Outras aulas", aulas: [a] });
  }
  return grupos;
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
