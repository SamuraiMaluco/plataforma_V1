import "server-only";
import { prisma } from "@app/db";
import { cacheLife, cacheTag } from "next/cache";
import { type Autor, autorDe, SELECT_AUTOR } from "./autoria";
import { ETIQUETA_CATALOGO } from "./catalogo";

// Catálogo de cursos à venda (igual para todos, visitante ou aluno): em cache.
// À venda = publicado e com preço (0 = grátis). Os números contam só o que o
// aluno vai ver de verdade (publicado, das matérias do curso).

export type CursoNaVitrine = {
  id: string;
  nome: string;
  descricao: string | null;
  precoCentavos: number;
  acessoMeses: number | null;
  materias: string[];
  aulas: number;
  materiais: number;
  simulados: number;
  questoes: number;
  autor: Autor | null;
};

export async function cursosAVenda(): Promise<CursoNaVitrine[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  const cursos = await prisma.concurso.findMany({
    where: { status: "PUBLICADO", precoCentavos: { not: null } },
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      descricao: true,
      precoCentavos: true,
      acessoMeses: true,
      autor: SELECT_AUTOR,
      disciplinas: { orderBy: { ordem: "asc" }, select: { disciplina: { select: { id: true, nome: true } } } },
      _count: {
        select: {
          materiais: true,
          simulados: { where: { status: "PUBLICADO", questoes: { some: {} } } },
        },
      },
      // Conta como o aluno vê: aula publicada com vídeo (os módulos organizam, a matéria não filtra).
      aulas: { where: { aula: { status: "PUBLICADO", videoId: { not: "" } } }, select: { aulaId: true } },
    },
  });
  const disciplinaIds = [...new Set(cursos.flatMap((c) => c.disciplinas.map((d) => d.disciplina.id)))];
  const porDisciplina = disciplinaIds.length
    ? await prisma.questao.groupBy({
        by: ["disciplinaId"],
        where: { status: "PUBLICADA", disciplinaId: { in: disciplinaIds } },
        _count: { _all: true },
      })
    : [];
  const questoesDe = new Map(porDisciplina.map((g) => [g.disciplinaId, g._count._all]));
  return cursos.map((c) => {
    const ids = new Set(c.disciplinas.map((d) => d.disciplina.id));
    return {
      id: c.id,
      nome: c.nome,
      descricao: c.descricao,
      precoCentavos: c.precoCentavos ?? 0,
      acessoMeses: c.acessoMeses,
      materias: c.disciplinas.map((d) => d.disciplina.nome),
      aulas: c.aulas.length,
      materiais: c._count.materiais,
      simulados: c._count.simulados,
      questoes: [...ids].reduce((t, id) => t + (questoesDe.get(id) ?? 0), 0),
      autor: autorDe(c.autor),
    };
  });
}
