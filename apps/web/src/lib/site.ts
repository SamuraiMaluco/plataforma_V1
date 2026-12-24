import "server-only";
import { prisma, versaoPublicada } from "@app/db";
import {
  DOCUMENTO_PADRAO,
  type DocumentoPagina,
  lerDocumento,
  lerTema,
  midiasDoDocumento,
  TEMA_PADRAO,
  type Tema,
} from "@app/validators";
import { cacheLife, cacheTag } from "next/cache";
import { ETIQUETA_CATALOGO } from "./catalogo";
import { type CursoNaVitrine, cursosAVenda } from "./vitrine";

// Dados da Personalização do Site para desenhar as páginas: documento da página,
// identidade (tema) e tudo o que as seções citam (mídias, cursos, professores,
// depoimentos), já resolvido. O renderizador recebe isto pronto e não consulta
// o banco: o mesmo código desenha a página pública e a prévia do editor.

/** Limpa o cache da página pública (ao publicar ou restaurar). */
export const ETIQUETA_SITE = "site";

export type MidiaPublica = {
  id: string;
  tipo: "IMAGEM" | "VIDEO";
  url: string;
  mime: string;
  largura: number | null;
  altura: number | null;
  alt: string;
  legenda: string;
  focoX: number;
  focoY: number;
  variantes: { largura: number; url: string }[];
};

export type ProfessorPublico = {
  id: string;
  nome: string;
  fotoUrl: string | null;
  formacao: string;
  especialidades: string;
  disciplinas: string;
  bio: string;
  experiencia: string;
  redes: { rede: string; href: string }[];
  videoUrl: string;
  cursos: { id: string; nome: string }[];
};

export type DepoimentoPublico = {
  id: string;
  nome: string;
  fotoMidiaId: string | null;
  texto: string;
  concurso: string;
  resultado: string;
  videoUrl: string;
};

export type CursoDoSite = CursoNaVitrine & { criadoEm: string; disciplinaIds: string[]; vendas: number };

export type DadosSite = {
  midias: Record<string, MidiaPublica>;
  cursos: CursoDoSite[];
  professores: ProfessorPublico[];
  depoimentos: DepoimentoPublico[];
};

export type SiteMontado = { documento: DocumentoPagina; tema: Tema; dados: DadosSite; versao: number | null };

export const urlMidia = (chave: string) => `/midia/${chave}`;

type LinhaMidia = {
  id: string;
  tipo: "IMAGEM" | "VIDEO";
  chave: string;
  mime: string;
  largura: number | null;
  altura: number | null;
  alt: string;
  legenda: string;
  focoX: number;
  focoY: number;
  variantes: unknown;
};

export function midiaPublica(m: LinhaMidia): MidiaPublica {
  const variantes = Array.isArray(m.variantes)
    ? (m.variantes as { largura?: unknown; chave?: unknown }[])
        .filter((v) => typeof v?.largura === "number" && typeof v?.chave === "string")
        .map((v) => ({ largura: v.largura as number, url: urlMidia(v.chave as string) }))
    : [];
  return {
    id: m.id,
    tipo: m.tipo,
    url: urlMidia(m.chave),
    mime: m.mime,
    largura: m.largura,
    altura: m.altura,
    alt: m.alt,
    legenda: m.legenda,
    focoX: m.focoX,
    focoY: m.focoY,
    variantes,
  };
}

export const SELECT_MIDIA = {
  id: true,
  tipo: true,
  chave: true,
  mime: true,
  largura: true,
  altura: true,
  alt: true,
  legenda: true,
  focoX: true,
  focoY: true,
  variantes: true,
} as const;

/**
 * Resolve tudo o que o documento e o tema citam. Referência que sumiu (mídia
 * apagada, curso despublicado, professor oculto, depoimento sem autorização)
 * simplesmente não aparece: a página nunca quebra por isso.
 */
export async function resolverDados(documento: DocumentoPagina, tema: Tema): Promise<DadosSite> {
  const tipos = new Set(documento.secoes.filter((s) => s.ativa).map((s) => s.tipo));
  const [cursos, professores, depoimentos] = await Promise.all([
    tipos.has("vitrine") ? cursosDoSite() : Promise.resolve([]),
    tipos.has("professores") ? professoresVisiveis() : Promise.resolve([]),
    tipos.has("depoimentos") ? depoimentosPublicados() : Promise.resolve([]),
  ]);
  const ids = new Set([...midiasDoDocumento(documento), ...midiasDoDocumento(tema)]);
  for (const d of depoimentos) if (d.fotoMidiaId) ids.add(d.fotoMidiaId);
  const linhas = ids.size ? await prisma.midia.findMany({ where: { id: { in: [...ids] } }, select: SELECT_MIDIA }) : [];
  return {
    midias: Object.fromEntries(linhas.map((m) => [m.id, midiaPublica(m)])),
    cursos,
    professores,
    depoimentos,
  };
}

/** Cursos à venda (os mesmos do catálogo) com data, matérias e vendas pagas. */
async function cursosDoSite(): Promise<CursoDoSite[]> {
  const [base, extras, vendas] = await Promise.all([cursosAVenda(), extrasDosCursos(), vendasPagas()]);
  const extra = new Map(extras.map((e) => [e.id, e]));
  return base.map((c) => ({
    ...c,
    criadoEm: extra.get(c.id)?.criadoEm ?? "",
    disciplinaIds: extra.get(c.id)?.disciplinaIds ?? [],
    vendas: vendas[c.id] ?? 0,
  }));
}

async function extrasDosCursos() {
  "use cache";
  cacheLife("minutes");
  cacheTag(ETIQUETA_CATALOGO);
  const cursos = await prisma.concurso.findMany({
    where: { status: "PUBLICADO", precoCentavos: { not: null } },
    select: { id: true, criadoEm: true, disciplinas: { select: { disciplinaId: true } } },
  });
  return cursos.map((c) => ({
    id: c.id,
    criadoEm: c.criadoEm.toISOString(),
    disciplinaIds: c.disciplinas.map((d) => d.disciplinaId),
  }));
}

/** "Mais vendidos" só com dado confiável: pedidos PAGOS (estornados e pendentes não contam). */
async function vendasPagas(): Promise<Record<string, number>> {
  "use cache";
  cacheLife("hours");
  cacheTag(ETIQUETA_CATALOGO);
  const grupos = await prisma.pedido.groupBy({ by: ["concursoId"], where: { status: "PAGO" }, _count: { _all: true } });
  return Object.fromEntries(grupos.map((g) => [g.concursoId, g._count._all]));
}

async function professoresVisiveis(): Promise<ProfessorPublico[]> {
  const perfis = await prisma.perfilProfessor.findMany({
    where: {
      visivelNoSite: true,
      // Só quem é da equipe hoje (professor revogado sai do site).
      usuario: { papel: { in: ["ADMIN", "PROFESSOR"] } },
    },
    orderBy: [{ ordem: "asc" }, { usuario: { name: "asc" } }],
    select: {
      usuarioId: true,
      formacao: true,
      especialidades: true,
      disciplinas: true,
      bio: true,
      experiencia: true,
      redes: true,
      videoUrl: true,
      usuario: {
        select: {
          name: true,
          fotoChave: true,
          cursosAutor: {
            where: { status: "PUBLICADO", precoCentavos: { not: null } },
            orderBy: { nome: "asc" },
            select: { id: true, nome: true },
          },
        },
      },
    },
  });
  return perfis.map((p) => ({
    id: p.usuarioId,
    nome: p.usuario.name,
    fotoUrl: p.usuario.fotoChave ? `/fotos/${p.usuarioId}` : null,
    formacao: p.formacao,
    especialidades: p.especialidades,
    disciplinas: p.disciplinas,
    bio: p.bio,
    experiencia: p.experiencia,
    redes: Array.isArray(p.redes) ? (p.redes as { rede: string; href: string }[]) : [],
    videoUrl: p.videoUrl,
    cursos: p.usuario.cursosAutor,
  }));
}

/** Só publicados E com a autorização de divulgação registrada. */
async function depoimentosPublicados(): Promise<DepoimentoPublico[]> {
  return prisma.depoimento.findMany({
    where: { publicado: true, autorizacaoEm: { not: null }, NOT: { autorizacaoComo: "" } },
    orderBy: [{ ordem: "asc" }, { criadoEm: "desc" }],
    take: 48,
    select: { id: true, nome: true, fotoMidiaId: true, texto: true, concurso: true, resultado: true, videoUrl: true },
  });
}

/**
 * Página pública: a versão publicada (ou a página inicial original, enquanto
 * nada foi publicado), em cache até a próxima publicação.
 */
export async function sitePublicado(): Promise<SiteMontado> {
  "use cache";
  cacheLife("hours");
  cacheTag(ETIQUETA_SITE, ETIQUETA_CATALOGO);
  const [pagina, global] = await Promise.all([versaoPublicada(prisma, "inicio"), versaoPublicada(prisma, "global")]);
  const documento = pagina ? lerDocumento(pagina.conteudo) : DOCUMENTO_PADRAO;
  const tema = global ? lerTema(global.conteudo) : TEMA_PADRAO;
  const dados = await resolverDados(documento, tema);
  return { documento, tema, dados, versao: pagina?.numero ?? null };
}

/** Só a identidade publicada (cabeçalho, nome, favicon) para outras páginas. */
export async function temaPublicado(): Promise<{
  tema: Tema;
  logo: MidiaPublica | null;
  favicon: MidiaPublica | null;
}> {
  "use cache";
  cacheLife("hours");
  cacheTag(ETIQUETA_SITE);
  const global = await versaoPublicada(prisma, "global");
  const tema = global ? lerTema(global.conteudo) : TEMA_PADRAO;
  const ids = [tema.logoMidiaId, tema.faviconMidiaId].filter((v): v is string => !!v);
  const linhas = ids.length ? await prisma.midia.findMany({ where: { id: { in: ids } }, select: SELECT_MIDIA }) : [];
  const achar = (id: string | null) => {
    const m = linhas.find((l) => l.id === id);
    return m ? midiaPublica(m) : null;
  };
  return { tema, logo: achar(tema.logoMidiaId), favicon: achar(tema.faviconMidiaId) };
}
