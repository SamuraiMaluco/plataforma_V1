import "server-only";
import { prisma } from "@app/db";
import { achatar, montarArvore } from "@/lib/arvore";
import { exigirEquipe } from "@/lib/sessao";

export type OpcoesEditor = {
  disciplinas: { id: string; nome: string; assuntos: { id: string; nome: string; nivel: number }[] }[];
};

/** Listas que o editor de questão precisa: disciplinas com a árvore de assuntos. */
export async function carregarOpcoes(): Promise<OpcoesEditor> {
  await exigirEquipe();
  const disciplinas = await prisma.disciplina.findMany({
    orderBy: { nome: "asc" },
    select: { id: true, nome: true, assuntos: { select: { id: true, nome: true, paiId: true } } },
  });
  return {
    disciplinas: disciplinas.map((d) => ({
      id: d.id,
      nome: d.nome,
      assuntos: achatar(montarArvore(d.assuntos)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel })),
    })),
  };
}
