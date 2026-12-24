"use server";

import {
  criarPrevia,
  type PaginaSite,
  type Prisma,
  prisma,
  publicarRascunho,
  restaurarVersao,
  salvarRascunho,
} from "@app/db";
import { dadosMidiaSchema, errosPorCampo, filtroMidiasSchema, temaSchema, validarDocumento } from "@app/validators";
import { updateTag } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { apagarMidiaDoSite, SELECT_MIDIA_ADMIN, substituirMidia, usosDasMidias } from "@/lib/midias";
import { registrarEvento } from "@/lib/seguranca";
import { exigirAdminNaAcao } from "@/lib/sessao";
import { ETIQUETA_SITE, midiaPublica } from "@/lib/site";
import { abrirPagina } from "@/lib/site-admin";

// Ações da Personalização do Site. Cada uma confere o admin de novo (podem ser
// chamadas por POST direto, sem a tela) e valida tudo no servidor: o que a tela
// valida antes é só conforto.

export type ErroCampo = { secaoId: string | null; caminho: string; mensagem: string };
export type RespostaPagina =
  | { ok: true; revisao: number; mensagem: string; numero?: number }
  | { ok: false; mensagem: string; erros?: ErroCampo[]; conflito?: boolean };

const paginaSchema = z.enum(["inicio", "global"]);

function validar(
  pagina: PaginaSite,
  conteudo: unknown,
): { ok: true; limpo: object } | { ok: false; erros: ErroCampo[] } {
  if (pagina === "inicio") {
    const r = validarDocumento(conteudo);
    return r.ok ? { ok: true, limpo: r.documento } : { ok: false, erros: r.erros };
  }
  const r = temaSchema.safeParse(conteudo);
  if (r.success) return { ok: true, limpo: r.data };
  return {
    ok: false,
    erros: Object.entries(errosPorCampo(r.error)).map(([caminho, mensagem]) => ({ secaoId: null, caminho, mensagem })),
  };
}

const CONFLITO =
  "Outra aba (ou outra pessoa) salvou esta página depois que você abriu. Recarregue para ver a versão mais nova; suas mudanças continuam aqui até você recarregar.";

export async function salvarPagina(paginaBruta: string, conteudo: unknown, revisao: number): Promise<RespostaPagina> {
  const usuario = await exigirAdminNaAcao();
  const pagina = paginaSchema.parse(paginaBruta);
  const v = validar(pagina, conteudo);
  if (!v.ok) return { ok: false, mensagem: "Corrija os campos marcados antes de salvar.", erros: v.erros };
  const r = await salvarRascunho(
    prisma,
    pagina,
    v.limpo as Prisma.InputJsonValue,
    z.number().int().min(0).parse(revisao),
    usuario.id,
  );
  if (!r.ok) return { ok: false, mensagem: CONFLITO, conflito: true };
  return { ok: true, revisao: r.revisao, mensagem: "Rascunho salvo. O site só muda quando você publicar." };
}

/** Salva (se mudou) e publica. O visitante passa a ver na próxima visita. */
export async function publicarPagina(
  paginaBruta: string,
  conteudo: unknown,
  revisao: number,
  nota: string,
): Promise<RespostaPagina> {
  const usuario = await exigirAdminNaAcao();
  const pagina = paginaSchema.parse(paginaBruta);
  const v = validar(pagina, conteudo);
  if (!v.ok) return { ok: false, mensagem: "Corrija os campos marcados antes de publicar.", erros: v.erros };
  const salvo = await salvarRascunho(
    prisma,
    pagina,
    v.limpo as Prisma.InputJsonValue,
    z.number().int().min(0).parse(revisao),
    usuario.id,
  );
  if (!salvo.ok) return { ok: false, mensagem: CONFLITO, conflito: true };
  const p = await publicarRascunho(prisma, pagina, salvo.revisao, usuario.id, String(nota ?? "").slice(0, 200));
  if (!p.ok) return { ok: false, mensagem: CONFLITO, conflito: true };
  updateTag(ETIQUETA_SITE);
  await registrarEvento("SITE_PUBLICADO", {
    cabecalhos: await headers(),
    usuarioId: usuario.id,
    detalhe: `${pagina} v${p.numero}`,
  });
  return {
    ok: true,
    revisao: salvo.revisao,
    numero: p.numero,
    mensagem: `Publicado (versão ${p.numero}). ${pagina === "inicio" ? "A página inicial" : "A identidade"} já está no ar.`,
  };
}

/** Traz uma versão antiga para o rascunho (o site só muda ao publicar de novo). */
export async function restaurarVersaoAcao(paginaBruta: string, versaoId: string): Promise<RespostaPagina> {
  const usuario = await exigirAdminNaAcao();
  const pagina = paginaSchema.parse(paginaBruta);
  const r = await restaurarVersao(prisma, pagina, z.uuid().parse(versaoId), usuario.id);
  if (!r.ok) return { ok: false, mensagem: "Esta versão não existe mais." };
  await registrarEvento("SITE_RESTAURADO", {
    cabecalhos: await headers(),
    usuarioId: usuario.id,
    detalhe: `${pagina} v${r.numero}`,
  });
  return {
    ok: true,
    revisao: r.revisao,
    mensagem: `A versão ${r.numero} voltou para o rascunho. Confira na prévia e publique para valer no site.`,
  };
}

/**
 * Prévia do que está no editor (ainda não salvo). Guarda por pouco tempo e só
 * quem criou consegue abrir. O que falta (o tema, ao editar a página; a página,
 * ao editar o tema) vem do rascunho atual.
 */
export async function criarPreviaAcao(dados: { documento?: unknown; tema?: unknown }): Promise<{ id: string }> {
  const usuario = await exigirAdminNaAcao();
  const tamanho = JSON.stringify(dados ?? {}).length;
  if (tamanho > 1_000_000) throw new Error("Conteúdo grande demais para a prévia.");
  const documento = dados.documento ?? (await abrirPagina("inicio")).conteudo;
  const tema = dados.tema ?? (await abrirPagina("global")).conteudo;
  const id = await criarPrevia(prisma, {
    pagina: "inicio",
    conteudo: documento as Prisma.InputJsonValue,
    tema: tema as Prisma.InputJsonValue,
    autorId: usuario.id,
  });
  return { id };
}

// --- Biblioteca de mídias -----------------------------------------------------

export type MidiaAdmin = ReturnType<typeof midiaPublica> & {
  nome: string;
  pasta: string;
  bytes: number;
  criadaEm: string;
  usos: { onde: string; bloqueia: boolean }[];
};

export async function listarMidias(filtroBruto: unknown): Promise<{ midias: MidiaAdmin[]; pastas: string[] }> {
  await exigirAdminNaAcao();
  const f = filtroMidiasSchema.parse(filtroBruto ?? {});
  const [linhas, pastas, usos] = await Promise.all([
    prisma.midia.findMany({
      where: {
        ...(f.tipo ? { tipo: f.tipo } : {}),
        ...(f.pasta ? { pasta: f.pasta } : {}),
        ...(f.busca
          ? {
              OR: [
                { nome: { contains: f.busca, mode: "insensitive" } },
                { alt: { contains: f.busca, mode: "insensitive" } },
                { legenda: { contains: f.busca, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { criadaEm: "desc" },
      take: 300,
      select: SELECT_MIDIA_ADMIN,
    }),
    prisma.midia.findMany({
      where: { NOT: { pasta: "" } },
      distinct: ["pasta"],
      orderBy: { pasta: "asc" },
      select: { pasta: true },
    }),
    usosDasMidias(),
  ]);
  const midias = linhas
    .map((m) => ({
      ...midiaPublica(m),
      nome: m.nome,
      pasta: m.pasta,
      bytes: m.bytes,
      criadaEm: m.criadaEm.toISOString(),
      usos: usos.get(m.id) ?? [],
    }))
    .filter((m) => (f.uso === "usadas" ? m.usos.length > 0 : f.uso === "sem-uso" ? m.usos.length === 0 : true));
  return { midias, pastas: pastas.map((p) => p.pasta) };
}

export type RespostaSimples =
  | { ok: true; mensagem: string }
  | { ok: false; mensagem: string; erros?: Record<string, string> };

export async function atualizarMidia(id: string, dadosBrutos: unknown): Promise<RespostaSimples> {
  await exigirAdminNaAcao();
  const r = dadosMidiaSchema.safeParse(dadosBrutos);
  if (!r.success) return { ok: false, mensagem: "Confira os campos.", erros: errosPorCampo(r.error) };
  const existe = await prisma.midia.updateMany({ where: { id: z.uuid().parse(id) }, data: r.data });
  if (!existe.count) return { ok: false, mensagem: "Esta mídia não existe mais." };
  // Texto alternativo e legenda aparecem no site: a página pública passa a mostrar os novos.
  updateTag(ETIQUETA_SITE);
  return { ok: true, mensagem: "Mídia atualizada." };
}

export async function apagarMidia(
  id: string,
): Promise<RespostaSimples & { usos?: { onde: string; bloqueia: boolean }[] }> {
  const usuario = await exigirAdminNaAcao();
  const midiaId = z.uuid().parse(id);
  const usos = (await usosDasMidias([midiaId])).get(midiaId) ?? [];
  const bloqueios = usos.filter((u) => u.bloqueia);
  if (bloqueios.length) {
    return {
      ok: false,
      mensagem: "Esta mídia está em uso. Troque por outra (ou tire das seções) antes de apagar.",
      usos: bloqueios,
    };
  }
  let nome: string;
  try {
    nome = (await apagarMidiaDoSite(midiaId)).nome;
  } catch {
    return { ok: false, mensagem: "Esta mídia não existe mais." };
  }
  await registrarEvento("MIDIA_APAGADA", { cabecalhos: await headers(), usuarioId: usuario.id, detalhe: nome });
  return { ok: true, mensagem: `“${nome}” apagada.` };
}

/** Alternativa segura a apagar: troca a mídia por outra nos rascunhos e depoimentos. */
export async function substituirMidiaAcao(antiga: string, nova: string | null): Promise<RespostaSimples> {
  await exigirAdminNaAcao();
  const de = z.uuid().parse(antiga);
  const para = nova === null ? null : z.uuid().parse(nova);
  if (para) {
    const [a, b] = await Promise.all([
      prisma.midia.findUnique({ where: { id: de }, select: { tipo: true } }),
      prisma.midia.findUnique({ where: { id: para }, select: { tipo: true } }),
    ]);
    if (!a || !b) return { ok: false, mensagem: "Mídia não encontrada." };
    if (a.tipo !== b.tipo) return { ok: false, mensagem: "Troque imagem por imagem e vídeo por vídeo." };
  }
  const r = await substituirMidia(de, para);
  updateTag(ETIQUETA_SITE);
  const partes = [
    r.paginas ? `${r.paginas} rascunho${r.paginas > 1 ? "s" : ""}` : "",
    r.depoimentos ? `${r.depoimentos} depoimento${r.depoimentos > 1 ? "s" : ""}` : "",
  ].filter(Boolean);
  return {
    ok: true,
    mensagem: partes.length
      ? `Trocada em ${partes.join(" e ")}. Se ela ainda aparece na versão publicada, publique a página para liberar.`
      : "Nenhum rascunho ou depoimento usava esta mídia.",
  };
}

/** Prévia de uma versão do histórico (para conferir antes de restaurar). */
export async function previaDaVersao(versaoId: string): Promise<{ id: string } | { erro: string }> {
  const usuario = await exigirAdminNaAcao();
  const v = await prisma.versaoSite.findUnique({
    where: { id: z.uuid().parse(versaoId) },
    select: { pagina: true, conteudo: true },
  });
  if (!v) return { erro: "Esta versão não existe mais." };
  const documento = v.pagina === "inicio" ? v.conteudo : (await abrirPagina("inicio")).conteudo;
  const tema = v.pagina === "global" ? v.conteudo : (await abrirPagina("global")).conteudo;
  const id = await criarPrevia(prisma, {
    pagina: "inicio",
    conteudo: documento as Prisma.InputJsonValue,
    tema: tema as Prisma.InputJsonValue,
    autorId: usuario.id,
  });
  return { id };
}
