import "server-only";
import { createHash } from "node:crypto";
import { type Prisma, prisma } from "@app/db";
import {
  LADO_MAXIMO_IMAGEM,
  LARGURAS_VARIANTES,
  midiasDoDocumento,
  nomeDeMidia,
  type TipoVideo,
} from "@app/validators";
import sharp, { type Sharp } from "sharp";
import { apagarArquivo, confirmarFluxo, guardarComChave, guardarImagem } from "./arquivos";

// Biblioteca de mídias do site. O arquivo fica no armazenamento (ARQUIVOS_DIR,
// o mesmo dos PDFs); o banco guarda só os dados. Imagens são reprocessadas no
// servidor (sharp): giradas pela orientação da câmera, sem metadados (GPS etc.),
// no máximo 2400 px e em WebP, com transparência preservada, mais versões menores.

export type ImagemProcessada = {
  conteudo: Buffer;
  largura: number;
  altura: number;
  variantes: { largura: number; conteudo: Buffer }[];
};

export class ImagemInvalida extends Error {}

export async function processarImagem(entrada: Uint8Array): Promise<ImagemProcessada> {
  let base: Sharp;
  let largura: number;
  let altura: number;
  try {
    // limitInputPixels: recusa "bombas" de descompressão (imagem minúscula em bytes e gigante em pixels).
    base = sharp(entrada, { failOn: "error", limitInputPixels: 50_000_000 }).rotate();
    const girada = await base
      .clone()
      .resize({ width: LADO_MAXIMO_IMAGEM, height: LADO_MAXIMO_IMAGEM, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82, alphaQuality: 90, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    largura = girada.info.width;
    altura = girada.info.height;
    const variantes: ImagemProcessada["variantes"] = [];
    for (const l of LARGURAS_VARIANTES) {
      if (l >= largura) continue;
      const v = await base.clone().resize({ width: l }).webp({ quality: 80, alphaQuality: 90, effort: 4 }).toBuffer();
      variantes.push({ largura: l, conteudo: v });
    }
    return { conteudo: girada.data, largura, altura, variantes };
  } catch {
    throw new ImagemInvalida("Não foi possível ler esta imagem.");
  }
}

export const SELECT_MIDIA_ADMIN = {
  id: true,
  tipo: true,
  chave: true,
  mime: true,
  bytes: true,
  largura: true,
  altura: true,
  variantes: true,
  nome: true,
  alt: true,
  legenda: true,
  pasta: true,
  focoX: true,
  focoY: true,
  criadaEm: true,
} as const;

/**
 * Guarda uma imagem enviada. O mesmo arquivo enviado de novo devolve a mídia
 * que já existe (sem duplicar no disco nem no banco).
 */
export async function guardarImagemDoSite(entrada: Uint8Array, nomeArquivo: string, autorId: string, pasta = "") {
  const hash = createHash("sha256").update(entrada).digest("hex");
  const existente = await prisma.midia.findUnique({ where: { hash }, select: SELECT_MIDIA_ADMIN });
  if (existente) return { midia: existente, duplicada: true };
  const img = await processarImagem(entrada);
  const chave = await guardarImagem(img.conteudo, "webp");
  const base = chave.replace(/\.webp$/, "");
  const variantes: { largura: number; chave: string }[] = [];
  try {
    for (const v of img.variantes) {
      const k = `${base}-w${v.largura}.webp`;
      await guardarComChave(k, v.conteudo);
      variantes.push({ largura: v.largura, chave: k });
    }
    const midia = await prisma.midia.create({
      data: {
        tipo: "IMAGEM",
        chave,
        mime: "image/webp",
        bytes: img.conteudo.byteLength,
        largura: img.largura,
        altura: img.altura,
        variantes,
        nome: nomeDeMidia(nomeArquivo),
        pasta,
        hash,
        autorId,
      },
      select: SELECT_MIDIA_ADMIN,
    });
    return { midia, duplicada: false };
  } catch (e) {
    await apagarArquivo(chave);
    for (const v of variantes) await apagarArquivo(v.chave);
    throw e;
  }
}

/** Guarda um vídeo já recebido no disco (temporário) e conferido. */
export async function guardarVideoDoSite(
  dados: { temporario: string; hash: string; bytes: number; tipo: TipoVideo },
  nomeArquivo: string,
  autorId: string,
  pasta = "",
) {
  const existente = await prisma.midia.findUnique({ where: { hash: dados.hash }, select: SELECT_MIDIA_ADMIN });
  if (existente) return { midia: existente, duplicada: true, usouTemporario: false };
  const chave = await confirmarFluxo(dados.temporario, dados.tipo);
  try {
    const midia = await prisma.midia.create({
      data: {
        tipo: "VIDEO",
        chave,
        mime: dados.tipo === "mp4" ? "video/mp4" : "video/webm",
        bytes: dados.bytes,
        nome: nomeDeMidia(nomeArquivo),
        pasta,
        hash: dados.hash,
        autorId,
      },
      select: SELECT_MIDIA_ADMIN,
    });
    return { midia, duplicada: false, usouTemporario: true };
  } catch (e) {
    await apagarArquivo(chave);
    throw e;
  }
}

// --- Onde cada mídia está sendo usada ----------------------------------------

export type Uso = { onde: string; bloqueia: boolean };

const NOME_PAGINA: Record<string, string> = { inicio: "Página inicial", global: "Identidade do site" };
const NOME_ESTADO: Record<string, string> = { RASCUNHO: "rascunho", PUBLICADA: "publicada", ARQUIVADA: "histórico" };

/**
 * Usos de cada mídia: rascunho e versão publicada das páginas e depoimentos
 * impedem apagar; versões antigas (histórico) só avisam.
 */
export async function usosDasMidias(ids?: string[]): Promise<Map<string, Uso[]>> {
  const usos = new Map<string, Uso[]>();
  const anotar = (id: string, uso: Uso) => {
    if (ids && !ids.includes(id)) return;
    const lista = usos.get(id) ?? [];
    if (!lista.some((u) => u.onde === uso.onde)) lista.push(uso);
    usos.set(id, lista);
  };
  const [versoes, depoimentos] = await Promise.all([
    prisma.versaoSite.findMany({ select: { pagina: true, estado: true, numero: true, conteudo: true } }),
    prisma.depoimento.findMany({
      where: ids ? { fotoMidiaId: { in: ids } } : { fotoMidiaId: { not: null } },
      select: { nome: true, fotoMidiaId: true },
    }),
  ]);
  for (const v of versoes) {
    const onde =
      v.estado === "ARQUIVADA"
        ? `${NOME_PAGINA[v.pagina] ?? v.pagina}, versão ${v.numero} (histórico)`
        : `${NOME_PAGINA[v.pagina] ?? v.pagina} (${NOME_ESTADO[v.estado]})`;
    for (const id of midiasDoDocumento(v.conteudo)) anotar(id, { onde, bloqueia: v.estado !== "ARQUIVADA" });
  }
  for (const d of depoimentos)
    if (d.fotoMidiaId) anotar(d.fotoMidiaId, { onde: `Depoimento de ${d.nome}`, bloqueia: true });
  return usos;
}

/** Apaga a mídia (banco e arquivos). Quem chama já conferiu que ela não está em uso. */
export async function apagarMidiaDoSite(id: string) {
  const m = await prisma.midia.delete({ where: { id }, select: { chave: true, variantes: true, nome: true } });
  await apagarArquivo(m.chave);
  if (Array.isArray(m.variantes))
    for (const v of m.variantes as { chave?: unknown }[])
      if (typeof v?.chave === "string") await apagarArquivo(v.chave);
  return m;
}

/** Troca uma mídia por outra em todo lugar onde trocar é seguro: rascunhos e depoimentos. */
export async function substituirMidia(antiga: string, nova: string | null) {
  const trocar = (valor: unknown): unknown => {
    if (valor === antiga) return nova;
    if (Array.isArray(valor)) return valor.map(trocar);
    if (valor && typeof valor === "object")
      return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, trocar(v)]));
    return valor;
  };
  return prisma.$transaction(async (tx) => {
    const rascunhos = await tx.versaoSite.findMany({
      where: { estado: "RASCUNHO" },
      select: { id: true, conteudo: true },
    });
    let paginas = 0;
    for (const r of rascunhos) {
      if (!midiasDoDocumento(r.conteudo).has(antiga)) continue;
      await tx.versaoSite.update({
        where: { id: r.id },
        data: { conteudo: trocar(r.conteudo) as Prisma.InputJsonValue, revisao: { increment: 1 } },
      });
      paginas++;
    }
    const dep = await tx.depoimento.updateMany({ where: { fotoMidiaId: antiga }, data: { fotoMidiaId: nova } });
    return { paginas, depoimentos: dep.count };
  });
}
