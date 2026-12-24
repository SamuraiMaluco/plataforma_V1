import "server-only";
import { prisma, rascunhoDaPagina, versaoPublicada } from "@app/db";
import { DOCUMENTO_PADRAO, lerDocumento, lerTema, TEMA_PADRAO } from "@app/validators";
import { midiaPublica, SELECT_MIDIA } from "./site";

// Dados do editor do site (admin). Nada daqui vai para a página pública.

export type OpcaoReferencia = { id: string; rotulo: string; detalhe?: string };
export type OpcoesReferencia = Record<"cursos" | "professores" | "depoimentos" | "disciplinas", OpcaoReferencia[]>;

/**
 * O que o editor abre: o rascunho, se houver; senão a versão publicada; senão a
 * página original. revisao 0 = ainda não existe rascunho no banco.
 */
export async function abrirPagina(pagina: "inicio" | "global") {
  const [rascunho, publicada] = await Promise.all([rascunhoDaPagina(prisma, pagina), versaoPublicada(prisma, pagina)]);
  const bruto = rascunho?.conteudo ?? publicada?.conteudo ?? null;
  const conteudo =
    pagina === "inicio" ? (bruto ? lerDocumento(bruto) : DOCUMENTO_PADRAO) : bruto ? lerTema(bruto) : TEMA_PADRAO;
  return {
    conteudo,
    revisao: rascunho?.revisao ?? 0,
    rascunhoEm: rascunho?.atualizadaEm.toISOString() ?? null,
    publicada: publicada ? { numero: publicada.numero, em: publicada.publicadaEm?.toISOString() ?? null } : null,
    // O rascunho é diferente do que está no ar? (para avisar "há alterações não publicadas")
    pendente: !!rascunho && JSON.stringify(rascunho.conteudo) !== JSON.stringify(publicada?.conteudo ?? null),
  };
}

export async function opcoesDeReferencia(): Promise<OpcoesReferencia> {
  const [cursos, professores, depoimentos, disciplinas] = await Promise.all([
    prisma.concurso.findMany({
      where: { status: "PUBLICADO", precoCentavos: { not: null } },
      orderBy: { nome: "asc" },
      select: { id: true, nome: true },
    }),
    prisma.perfilProfessor.findMany({
      where: { usuario: { papel: { in: ["ADMIN", "PROFESSOR"] } } },
      orderBy: [{ ordem: "asc" }],
      select: { usuarioId: true, visivelNoSite: true, usuario: { select: { name: true } } },
    }),
    prisma.depoimento.findMany({
      orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }],
      select: { id: true, nome: true, publicado: true, autorizacaoEm: true },
    }),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  return {
    cursos: cursos.map((c) => ({ id: c.id, rotulo: c.nome })),
    professores: professores.map((p) => ({
      id: p.usuarioId,
      rotulo: p.usuario.name,
      detalhe: p.visivelNoSite ? undefined : "oculto no site",
    })),
    depoimentos: depoimentos.map((d) => ({
      id: d.id,
      rotulo: d.nome,
      detalhe: d.publicado && d.autorizacaoEm ? undefined : "não publicado",
    })),
    disciplinas: disciplinas.map((d) => ({ id: d.id, rotulo: d.nome })),
  };
}

/** Mídias citadas (para mostrar miniaturas no editor sem abrir a biblioteca). */
export async function midiasPorId(ids: string[]) {
  if (!ids.length) return {};
  const linhas = await prisma.midia.findMany({ where: { id: { in: ids } }, select: SELECT_MIDIA });
  return Object.fromEntries(linhas.map((m) => [m.id, midiaPublica(m)]));
}
