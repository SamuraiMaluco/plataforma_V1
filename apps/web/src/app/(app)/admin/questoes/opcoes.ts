import "server-only";
import { prisma } from "@app/db";
import { achatar, montarArvore } from "@/lib/arvore";
import { rotuloProva } from "@/lib/rotulos";
import { exigirAdmin } from "@/lib/sessao";

export type OpcoesEditor = {
  disciplinas: { id: string; nome: string; assuntos: { id: string; nome: string; nivel: number }[] }[];
  provas: { id: string; rotulo: string }[];
};

/** Listas que o editor de questão precisa: disciplinas com a árvore de assuntos e provas. */
export async function carregarOpcoes(): Promise<OpcoesEditor> {
  await exigirAdmin();
  const [disciplinas, provas] = await Promise.all([
    prisma.disciplina.findMany({
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, assuntos: { select: { id: true, nome: true, paiId: true } } },
    }),
    prisma.prova.findMany({
      orderBy: [{ ano: "desc" }, { cargo: "asc" }],
      select: {
        id: true,
        ano: true,
        cargo: true,
        escolaridade: true,
        banca: { select: { sigla: true } },
        orgao: { select: { sigla: true, uf: true } },
      },
    }),
  ]);
  return {
    disciplinas: disciplinas.map((d) => ({
      id: d.id,
      nome: d.nome,
      assuntos: achatar(montarArvore(d.assuntos)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel })),
    })),
    provas: provas.map((p) => ({ id: p.id, rotulo: rotuloProva(p) })),
  };
}
