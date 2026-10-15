import "server-only";
import { prisma } from "@app/db";
import { achatar, montarArvore } from "@/lib/arvore";
import { rotuloOrgao } from "@/lib/rotulos";
import { exigirAdmin } from "@/lib/sessao";

export type OpcoesEditor = {
  disciplinas: { id: string; nome: string; assuntos: { id: string; nome: string; nivel: number }[] }[];
  bancas: { id: string; rotulo: string; sigla: string }[];
  orgaos: { id: string; rotulo: string; sigla: string }[];
};

/** Listas que o editor de questão precisa: disciplinas com a árvore de assuntos, bancas e órgãos. */
export async function carregarOpcoes(): Promise<OpcoesEditor> {
  await exigirAdmin();
  const [disciplinas, bancas, orgaos] = await Promise.all([
    prisma.disciplina.findMany({
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, assuntos: { select: { id: true, nome: true, paiId: true } } },
    }),
    prisma.banca.findMany({ orderBy: { sigla: "asc" }, select: { id: true, sigla: true, nome: true } }),
    prisma.orgao.findMany({
      orderBy: [{ sigla: "asc" }, { uf: "asc" }],
      select: { id: true, sigla: true, nome: true, uf: true },
    }),
  ]);
  return {
    disciplinas: disciplinas.map((d) => ({
      id: d.id,
      nome: d.nome,
      assuntos: achatar(montarArvore(d.assuntos)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel })),
    })),
    bancas: bancas.map((b) => ({ id: b.id, sigla: b.sigla, rotulo: `${b.sigla} · ${b.nome}` })),
    orgaos: orgaos.map((o) => ({ id: o.id, sigla: rotuloOrgao(o), rotulo: `${rotuloOrgao(o)} · ${o.nome}` })),
  };
}
