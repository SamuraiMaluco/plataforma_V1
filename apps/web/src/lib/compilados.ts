import "server-only";
import { prisma, type TipoCompilado } from "@app/db";
import { z } from "zod";

// Compilados ("playlists" do professor) e os filtros comuns dos bancos do
// painel: por compilado, por autor e pela ordem. Só a equipe vê; o aluno não.

export type ResumoCompilado = {
  id: string;
  titulo: string;
  autor: string | null;
  autorId: string | null;
  total: number;
};

export async function compiladosDoTipo(tipo: TipoCompilado): Promise<ResumoCompilado[]> {
  const lista = await prisma.compilado.findMany({
    where: { tipo },
    orderBy: { atualizadoEm: "desc" },
    take: 100,
    select: {
      id: true,
      titulo: true,
      autorId: true,
      autor: { select: { name: true } },
      _count: { select: { questoes: true, aulas: true, simulados: true } },
    },
  });
  return lista.map((c) => ({
    id: c.id,
    titulo: c.titulo,
    autorId: c.autorId,
    autor: c.autor?.name ?? null,
    total: c._count.questoes + c._count.aulas + c._count.simulados,
  }));
}

/** Em quais compilados está cada item da página (para marcar o botão "+ Compilado"). */
export async function compiladosDosItens(tipo: TipoCompilado, ids: string[]): Promise<Record<string, string[]>> {
  const mapa: Record<string, string[]> = {};
  if (ids.length === 0) return mapa;
  const linhas =
    tipo === "QUESTOES"
      ? (
          await prisma.compiladoQuestao.findMany({
            where: { questaoId: { in: ids } },
            select: { compiladoId: true, questaoId: true },
          })
        ).map((l) => [l.questaoId, l.compiladoId] as const)
      : tipo === "AULAS"
        ? (
            await prisma.compiladoAula.findMany({
              where: { aulaId: { in: ids } },
              select: { compiladoId: true, aulaId: true },
            })
          ).map((l) => [l.aulaId, l.compiladoId] as const)
        : (
            await prisma.compiladoSimulado.findMany({
              where: { simuladoId: { in: ids } },
              select: { compiladoId: true, simuladoId: true },
            })
          ).map((l) => [l.simuladoId, l.compiladoId] as const);
  for (const [item, compilado] of linhas) mapa[item] = [...(mapa[item] ?? []), compilado];
  return mapa;
}

/** Quem pode aparecer no filtro "Autor": a equipe atual e quem já foi professor. */
export async function autoresDaEquipe(): Promise<{ id: string; nome: string }[]> {
  const pessoas = await prisma.user.findMany({
    where: { OR: [{ papel: { in: ["ADMIN", "PROFESSOR"] } }, { professorDesde: { not: null } }] },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return pessoas.map((p) => ({ id: p.id, nome: p.name }));
}

export const ORDENS = { recentes: "Mais recentes", antigas: "Mais antigas", titulo: "Título (A–Z)" } as const;
export type Ordem = keyof typeof ORDENS;

/** Filtros comuns: ?compilado= ?autor= ?ordem= (valor estranho na URL vira "sem filtro"). */
export const filtrosComuns = z.object({
  compilado: z.uuid().optional().catch(undefined),
  autor: z.string().trim().min(1).max(64).optional().catch(undefined),
  ordem: z.enum(["recentes", "antigas", "titulo"]).catch("recentes"),
});
