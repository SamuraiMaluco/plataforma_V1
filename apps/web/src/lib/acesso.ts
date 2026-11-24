import "server-only";
import { type Prisma, prisma } from "@app/db";
import { cache } from "react";
import { ehEquipe } from "./papeis";

// O que o aluno comprou e pode ver. ÚNICO lugar que decide acesso a conteúdo
// pago (questões, simulados, aulas, materiais): as telas filtram com isto e as
// ações conferem com isto de novo. Admin vê tudo.
//
// Vale a matrícula vitalícia ou ainda não vencida, de curso publicado.

export type Acesso = {
  admin: boolean;
  /** Cursos (concursos) liberados. */
  cursos: Set<string>;
  /** Disciplinas dos editais dos cursos liberados: as questões que ele pode resolver. */
  disciplinas: Set<string>;
};

/** Uma leitura por requisição, mesmo que várias partes da tela peçam. */
export const acessoDoAluno = cache(async (usuarioId: string, papel: string): Promise<Acesso> => {
  // Equipe (admin e professor) vê todo o conteúdo: é quem produz e confere.
  const admin = ehEquipe(papel);
  const matriculas = await prisma.matricula.findMany({
    where: {
      usuarioId,
      OR: [{ expiraEm: null }, { expiraEm: { gt: new Date() } }],
      concurso: { status: "PUBLICADO" },
    },
    select: { concursoId: true, concurso: { select: { disciplinas: { select: { disciplinaId: true } } } } },
  });
  return {
    admin,
    cursos: new Set(matriculas.map((m) => m.concursoId)),
    disciplinas: new Set(matriculas.flatMap((m) => m.concurso.disciplinas.map((d) => d.disciplinaId))),
  };
});

export const podeVerCurso = (a: Acesso, concursoId: string) => a.admin || a.cursos.has(concursoId);
export const podeVerDisciplina = (a: Acesso, disciplinaId: string) => a.admin || a.disciplinas.has(disciplinaId);
/** Aluno sem curso nenhum (admin nunca está "sem curso"). */
export const semCurso = (a: Acesso) => !a.admin && a.cursos.size === 0;

/** Filtro de questões que o aluno pode ver (somado ao status PUBLICADA de cada tela). */
export function questoesLiberadas(a: Acesso): Prisma.QuestaoWhereInput {
  return a.admin ? {} : { disciplinaId: { in: [...a.disciplinas] } };
}
