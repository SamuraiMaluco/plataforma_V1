import "server-only";
import { type Prisma, prisma } from "@app/db";

// Anotações com o "endereço" delas (matéria › assunto, e a aula em que foram
// feitas). É assim que a anotação se localiza sozinha: o aluno não arquiva nada,
// ela aparece no curso, na matéria e no Início pelo lugar onde nasceu.

export const selecaoNota = {
  id: true,
  titulo: true,
  resumo: true,
  atualizadaEm: true,
  aulaId: true,
  disciplina: { select: { id: true, nome: true } },
  assunto: { select: { nome: true } },
  aula: { select: { titulo: true } },
} satisfies Prisma.NotaSelect;

export type NotaComLocal = Prisma.NotaGetPayload<{ select: typeof selecaoNota }>;

/** As anotações do aluno (só as dele), mais recentes primeiro. */
export function anotacoesDoAluno(usuarioId: string, onde: Prisma.NotaWhereInput = {}, take?: number) {
  return prisma.nota.findMany({
    where: { ...onde, usuarioId },
    orderBy: { atualizadaEm: "desc" },
    ...(take ? { take } : {}),
    select: selecaoNota,
  });
}
