// Versões das páginas do site (Personalização do Site). Regras:
// - por página: um RASCUNHO (o admin edita), uma PUBLICADA (o visitante vê) e as
//   ARQUIVADAS (histórico, para restaurar);
// - gravar o rascunho confere a revisão: duas abas não se sobrescrevem sem aviso;
// - publicar copia o rascunho (exatamente a revisão que foi validada) para uma
//   versão nova numerada, e a anterior vai para o histórico;
// - restaurar traz uma versão antiga de volta para o RASCUNHO (nunca direto ao público);
// - tudo de uma página numa transação com trava, para não haver duas publicadas.
// O conteúdo é validado ANTES, no servidor do app (packages/validators/src/site).

import type { EstadoVersaoSite, Prisma, PrismaClient } from "./generated/prisma/client";

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export const PAGINAS_SITE = ["inicio", "global"] as const;
export type PaginaSite = (typeof PAGINAS_SITE)[number];
/** Quantas versões antigas ficam guardadas por página (as mais velhas saem ao publicar). */
export const HISTORICO_MAXIMO = 50;
const VALIDADE_PREVIA_MS = 2 * 60 * 60 * 1000;

async function travarPagina(tx: Tx, pagina: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`site:${pagina}`}, 0))`;
}

export async function versaoPublicada(prisma: PrismaClient, pagina: PaginaSite) {
  return prisma.versaoSite.findFirst({
    where: { pagina, estado: "PUBLICADA" },
    select: { id: true, numero: true, conteudo: true, publicadaEm: true },
  });
}

export async function rascunhoDaPagina(prisma: PrismaClient, pagina: PaginaSite) {
  return prisma.versaoSite.findFirst({
    where: { pagina, estado: "RASCUNHO" },
    select: { id: true, conteudo: true, revisao: true, atualizadaEm: true, autorId: true },
  });
}

export type ResultadoRascunho = { ok: true; revisao: number } | { ok: false; motivo: "conflito"; revisaoAtual: number };

/**
 * Grava o rascunho. `revisaoEsperada` é a que o editor carregou (0 = ainda não
 * havia rascunho). Se outra aba gravou no meio, devolve conflito e não grava.
 */
export async function salvarRascunho(
  prisma: PrismaClient,
  pagina: PaginaSite,
  conteudo: Prisma.InputJsonValue,
  revisaoEsperada: number,
  autorId: string,
): Promise<ResultadoRascunho> {
  return prisma.$transaction(async (tx) => {
    await travarPagina(tx, pagina);
    const atual = await tx.versaoSite.findFirst({
      where: { pagina, estado: "RASCUNHO" },
      select: { id: true, revisao: true },
    });
    if ((atual?.revisao ?? 0) !== revisaoEsperada) {
      return { ok: false, motivo: "conflito", revisaoAtual: atual?.revisao ?? 0 } as const;
    }
    if (!atual) {
      const novo = await tx.versaoSite.create({
        data: { pagina, estado: "RASCUNHO", conteudo, autorId },
        select: { revisao: true },
      });
      return { ok: true, revisao: novo.revisao } as const;
    }
    const r = await tx.versaoSite.update({
      where: { id: atual.id },
      data: { conteudo, autorId, revisao: { increment: 1 } },
      select: { revisao: true },
    });
    return { ok: true, revisao: r.revisao } as const;
  });
}

export type ResultadoPublicacao =
  | { ok: true; numero: number; versaoId: string }
  | { ok: false; motivo: "sem-rascunho" | "conflito" };

/**
 * Publica o rascunho na revisão que foi validada. A publicada atual vai para o
 * histórico; o histórico guarda as HISTORICO_MAXIMO mais recentes.
 */
export async function publicarRascunho(
  prisma: PrismaClient,
  pagina: PaginaSite,
  revisaoValidada: number,
  autorId: string,
  nota?: string,
  agora = new Date(),
): Promise<ResultadoPublicacao> {
  return prisma.$transaction(async (tx) => {
    await travarPagina(tx, pagina);
    const rascunho = await tx.versaoSite.findFirst({ where: { pagina, estado: "RASCUNHO" } });
    if (!rascunho) return { ok: false, motivo: "sem-rascunho" } as const;
    if (rascunho.revisao !== revisaoValidada) return { ok: false, motivo: "conflito" } as const;
    const ultimo = await tx.versaoSite.aggregate({
      where: { pagina, estado: { not: "RASCUNHO" } },
      _max: { numero: true },
    });
    await tx.versaoSite.updateMany({ where: { pagina, estado: "PUBLICADA" }, data: { estado: "ARQUIVADA" } });
    const nova = await tx.versaoSite.create({
      data: {
        pagina,
        estado: "PUBLICADA",
        numero: (ultimo._max.numero ?? 0) + 1,
        conteudo: rascunho.conteudo as Prisma.InputJsonValue,
        autorId,
        nota: nota?.trim().slice(0, 200) || null,
        publicadaEm: agora,
      },
      select: { id: true, numero: true },
    });
    // Histórico limitado: as arquivadas mais antigas saem.
    const velhas = await tx.versaoSite.findMany({
      where: { pagina, estado: "ARQUIVADA" },
      orderBy: { numero: "desc" },
      skip: HISTORICO_MAXIMO,
      select: { id: true },
    });
    if (velhas.length) await tx.versaoSite.deleteMany({ where: { id: { in: velhas.map((v) => v.id) } } });
    return { ok: true, numero: nova.numero, versaoId: nova.id } as const;
  });
}

/**
 * Traz uma versão (publicada ou do histórico) de volta para o rascunho. O público
 * só vê depois de publicar de novo. Devolve a nova revisão do rascunho.
 */
export async function restaurarVersao(
  prisma: PrismaClient,
  pagina: PaginaSite,
  versaoId: string,
  autorId: string,
): Promise<{ ok: true; revisao: number; numero: number } | { ok: false; motivo: "nao-encontrada" }> {
  return prisma.$transaction(async (tx) => {
    await travarPagina(tx, pagina);
    const v = await tx.versaoSite.findFirst({
      where: { id: versaoId, pagina, estado: { in: ["PUBLICADA", "ARQUIVADA"] } },
      select: { conteudo: true, numero: true },
    });
    if (!v) return { ok: false, motivo: "nao-encontrada" } as const;
    const conteudo = v.conteudo as Prisma.InputJsonValue;
    const atual = await tx.versaoSite.findFirst({ where: { pagina, estado: "RASCUNHO" }, select: { id: true } });
    const r = atual
      ? await tx.versaoSite.update({
          where: { id: atual.id },
          data: { conteudo, autorId, revisao: { increment: 1 } },
          select: { revisao: true },
        })
      : await tx.versaoSite.create({
          data: { pagina, estado: "RASCUNHO", conteudo, autorId },
          select: { revisao: true },
        });
    return { ok: true, revisao: r.revisao, numero: v.numero } as const;
  });
}

export async function historicoDaPagina(prisma: PrismaClient, pagina: PaginaSite, limite = HISTORICO_MAXIMO) {
  return prisma.versaoSite.findMany({
    where: { pagina, estado: { in: ["PUBLICADA", "ARQUIVADA"] as EstadoVersaoSite[] } },
    orderBy: { numero: "desc" },
    take: limite,
    select: { id: true, numero: true, estado: true, nota: true, publicadaEm: true, autorId: true },
  });
}

/** Prévia do que está no editor (ainda não salvo). Some sozinha; limpa as vencidas. */
export async function criarPrevia(
  prisma: PrismaClient,
  dados: { pagina: PaginaSite; conteudo: Prisma.InputJsonValue; tema?: Prisma.InputJsonValue; autorId: string },
  agora = new Date(),
): Promise<string> {
  await prisma.previaSite.deleteMany({ where: { expiraEm: { lt: agora } } });
  const p = await prisma.previaSite.create({
    data: { ...dados, expiraEm: new Date(agora.getTime() + VALIDADE_PREVIA_MS) },
    select: { id: true },
  });
  return p.id;
}

/** A prévia só abre para quem a criou e enquanto não venceu. */
export async function lerPrevia(prisma: PrismaClient, id: string, autorId: string, agora = new Date()) {
  return prisma.previaSite.findFirst({
    where: { id, autorId, expiraEm: { gt: agora } },
    select: { pagina: true, conteudo: true, tema: true },
  });
}
