// Cadastros da Personalização do Site que não são seções: dados das mídias,
// apresentação dos professores e depoimentos. Conferidos no servidor.

import { z } from "zod";
import { hrefSeguro, urlVideoIncorporavel } from "./links";

// --- Mídias -----------------------------------------------------------------

export const MAX_BYTES_IMAGEM = 10 * 1024 * 1024; // 10 MB (antes de otimizar)
export const MAX_BYTES_VIDEO = 80 * 1024 * 1024; // 80 MB
/** Lado maior da imagem guardada; versões menores para telas pequenas. */
export const LADO_MAXIMO_IMAGEM = 2400;
export const LARGURAS_VARIANTES = [480, 960, 1600] as const;

export type TipoVideo = "mp4" | "webm";
/** Reconhece o vídeo pelo começo do arquivo (a extensão e o tipo do navegador não provam nada). */
export function tipoDeVideo(inicio: Uint8Array): TipoVideo | null {
  const b = (i: number) => inicio[i] ?? -1;
  // MP4/MOV (ISO BMFF): "ftyp" nos bytes 4 a 7.
  if (b(4) === 0x66 && b(5) === 0x74 && b(6) === 0x79 && b(7) === 0x70) {
    const marca = String.fromCharCode(b(8), b(9), b(10), b(11));
    // QuickTime (.mov) não toca em todo navegador: fica de fora.
    return marca === "qt  " ? null : "mp4";
  }
  // WebM (EBML).
  if (b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return "webm";
  return null;
}

const pasta = z
  .string()
  .trim()
  .max(40, "Pasta com no máximo 40 caracteres.")
  .regex(/^[\p{L}\p{N} _-]*$/u, "Pasta: só letras, números, espaço, hífen e sublinhado.");

export const dadosMidiaSchema = z.object({
  nome: z.string().trim().min(1, "Dê um nome.").max(120, "Nome com no máximo 120 caracteres."),
  alt: z.string().trim().max(250, "Texto alternativo com no máximo 250 caracteres.").default(""),
  legenda: z.string().trim().max(300, "Legenda com no máximo 300 caracteres.").default(""),
  pasta: pasta.default(""),
  focoX: z.coerce.number().int().min(0).max(100).default(50),
  focoY: z.coerce.number().int().min(0).max(100).default(50),
});
export type DadosMidia = z.infer<typeof dadosMidiaSchema>;

export const filtroMidiasSchema = z.object({
  busca: z.string().trim().max(80).default(""),
  tipo: z.enum(["", "IMAGEM", "VIDEO"]).default(""),
  pasta: pasta.default(""),
  uso: z.enum(["", "usadas", "sem-uso"]).default(""),
});

/** Nome legível a partir do nome do arquivo enviado. */
export function nomeDeMidia(nomeArquivo: string): string {
  const semExtensao = nomeArquivo.replace(/\.[A-Za-z0-9]{1,5}$/, "");
  const limpo = semExtensao
    .replace(/[\p{Cc}<>"`\\]/gu, "")
    .replace(/[_]+/g, " ")
    .trim();
  return (limpo || "Mídia").slice(0, 120);
}

// --- Redes e vídeos -------------------------------------------------------

export const REDES = [
  ["instagram", "Instagram"],
  ["youtube", "YouTube"],
  ["tiktok", "TikTok"],
  ["facebook", "Facebook"],
  ["linkedin", "LinkedIn"],
  ["x", "X (Twitter)"],
  ["whatsapp", "WhatsApp"],
  ["telegram", "Telegram"],
  ["lattes", "Currículo Lattes"],
  ["site", "Site"],
] as const;
export type Rede = (typeof REDES)[number][0];

const redeLink = z.object({
  rede: z.enum(REDES.map(([v]) => v) as [Rede, ...Rede[]]),
  href: z
    .string()
    .trim()
    .refine((v) => /^https:\/\//.test(v) && hrefSeguro(v), "Use um endereço https:// completo."),
});

const videoOpcional = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || urlVideoIncorporavel(v) !== null, "Use um link do YouTube ou do Vimeo.")
  .default("");

// --- Professores --------------------------------------------------------------

export const perfilProfessorSchema = z.object({
  formacao: z.string().trim().max(200, "Formação com no máximo 200 caracteres.").default(""),
  especialidades: z.string().trim().max(200, "Especialidades com no máximo 200 caracteres.").default(""),
  disciplinas: z.string().trim().max(200, "Disciplinas com no máximo 200 caracteres.").default(""),
  bio: z.string().trim().max(1500, "Biografia com no máximo 1.500 caracteres.").default(""),
  experiencia: z.string().trim().max(300, "Experiência com no máximo 300 caracteres.").default(""),
  redes: z.array(redeLink).max(6, "No máximo 6 redes.").default([]),
  videoUrl: videoOpcional,
  ordem: z.coerce.number().int().min(0).max(999).default(0),
  visivelNoSite: z.boolean().default(false),
});
export type PerfilProfessorDados = z.infer<typeof perfilProfessorSchema>;

// --- Depoimentos --------------------------------------------------------------

export const depoimentoSchema = z
  .object({
    nome: z.string().trim().min(1, "Informe o nome.").max(80, "Nome com no máximo 80 caracteres."),
    fotoMidiaId: z.uuid().nullable().default(null),
    texto: z.string().trim().min(1, "Escreva o depoimento.").max(600, "Depoimento com no máximo 600 caracteres."),
    concurso: z.string().trim().max(120).default(""),
    resultado: z.string().trim().max(120).default(""),
    videoUrl: videoOpcional,
    ordem: z.coerce.number().int().min(0).max(999).default(0),
    publicado: z.boolean().default(false),
    autorizacaoEm: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.")]).default(""),
    autorizacaoComo: z.string().trim().max(200).default(""),
  })
  .superRefine((d, ctx) => {
    // Nunca publicar sem a autorização de divulgação registrada.
    if (d.publicado && !d.autorizacaoEm)
      ctx.addIssue({
        code: "custom",
        path: ["autorizacaoEm"],
        message: "Para publicar, registre quando o aluno autorizou.",
      });
    if (d.publicado && !d.autorizacaoComo)
      ctx.addIssue({
        code: "custom",
        path: ["autorizacaoComo"],
        message: "Para publicar, registre como foi a autorização (ex.: e-mail de 10/03).",
      });
  });
export type DepoimentoDados = z.infer<typeof depoimentoSchema>;

// --- Agendamento das campanhas -----------------------------------------------

/** "AAAA-MM-DDTHH:MM" no horário de Brasília (sem horário de verão desde 2019) → Date. */
export function dataDeBrasilia(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null;
  const d = new Date(`${v}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** O banner está valendo agora? (vazio = sem limite daquele lado) */
export function bannerNoAr(b: { inicio: string; fim: string }, agora: Date): boolean {
  const ini = b.inicio ? dataDeBrasilia(b.inicio) : null;
  const fim = b.fim ? dataDeBrasilia(b.fim) : null;
  if (ini && agora < ini) return false;
  if (fim && agora >= fim) return false;
  return true;
}
