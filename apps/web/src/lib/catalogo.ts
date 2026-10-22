import "server-only";
import { prisma } from "@app/db";
import { cacheLife, cacheTag } from "next/cache";

// Dados que são iguais para todos os alunos (listas dos filtros). Ficam em cache
// no servidor: com milhares de alunos navegando, o banco não refaz a mesma
// consulta a cada clique. Qualquer gravação do admin limpa a etiqueta
// "catalogo" (ver lib/acao.ts), então mudança aparece na hora.

export const ETIQUETA_CATALOGO = "catalogo";

export async function opcoesDosFiltros() {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  const [concursos, disciplinas, bancas] = await Promise.all([
    prisma.concurso.findMany({
      where: { status: "PUBLICADO" },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true, disciplinas: { select: { disciplinaId: true } } },
    }),
    prisma.disciplina.findMany({
      where: { questoes: { some: { status: "PUBLICADA" } } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    prisma.banca.findMany({
      where: { questoes: { some: { status: "PUBLICADA" } } },
      orderBy: { sigla: "asc" },
      select: { id: true, sigla: true },
    }),
  ]);
  return { concursos, disciplinas, bancas };
}

export async function assuntosDaDisciplina(disciplinaId: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  return prisma.assunto.findMany({ where: { disciplinaId }, select: { id: true, nome: true, paiId: true } });
}
