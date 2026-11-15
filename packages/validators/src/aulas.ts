import { z } from "zod";
import { STATUS_PUBLICACAO } from "./conteudo";

// Aulas: vídeo no YouTube (não listado) + PDF opcional.
//
// Guardamos só o id do vídeo (11 caracteres), nunca o link colado: o player
// monta o endereço do youtube-nocookie, então nenhum outro site entra no iframe.

const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;
const HOSTS_YOUTUBE = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
]);

/**
 * Aceita os formatos que o admin costuma colar: youtu.be/ID, watch?v=ID,
 * /embed/ID, /shorts/ID, /live/ID ou o próprio id. Qualquer outra coisa: null.
 */
export function idDoYoutube(entrada: string): string | null {
  const texto = entrada.trim();
  if (ID_YOUTUBE.test(texto)) return texto;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(texto) ? texto : `https://${texto}`);
  } catch {
    return null;
  }
  if (!HOSTS_YOUTUBE.has(url.hostname.toLowerCase())) return null;
  const partes = url.pathname.split("/").filter(Boolean);
  const candidato =
    url.hostname.toLowerCase() === "youtu.be"
      ? partes[0]
      : partes[0] === "watch"
        ? url.searchParams.get("v")
        : ["embed", "shorts", "live", "v"].includes(partes[0] ?? "")
          ? partes[1]
          : null;
  return candidato && ID_YOUTUBE.test(candidato) ? candidato : null;
}

export const MAX_BYTES_MATERIAL = 30 * 1024 * 1024; // 30 MB por PDF
export const MAX_AULAS_CURSO = 500;

const opcional = (s: z.ZodString) =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), s.optional());

export const aulaSchema = z.object({
  titulo: z
    .string({ error: "Informe o título." })
    .trim()
    .min(3, "O título precisa de pelo menos 3 caracteres.")
    .max(160, "O título pode ter no máximo 160 caracteres."),
  descricao: opcional(z.string().trim().max(2000, "A descrição pode ter no máximo 2000 caracteres.")),
  disciplinaId: z.uuid({ error: "Escolha a disciplina." }),
  assuntoId: z.preprocess((v) => (v === "" ? undefined : v), z.uuid({ error: "Assunto inválido." }).optional()),
  video: z
    .string({ error: "Cole o link do vídeo no YouTube." })
    .trim()
    .min(1, "Cole o link do vídeo no YouTube.")
    .transform((v, ctx) => {
      const id = idDoYoutube(v);
      if (!id) {
        ctx.addIssue({ code: "custom", message: "Link do YouTube não reconhecido. Copie o link do vídeo." });
        return z.NEVER;
      }
      return id;
    }),
  duracaoMinutos: z.preprocess(
    (v) => (v === "" || v === undefined ? undefined : v),
    z.coerce
      .number({ error: "Use só números (minutos)." })
      .int("Use minutos inteiros.")
      .min(1, "No mínimo 1 minuto.")
      .max(600, "No máximo 600 minutos.")
      .optional(),
  ),
  status: z.enum(STATUS_PUBLICACAO).default("RASCUNHO"),
});

export type EntradaAula = z.input<typeof aulaSchema>;

/** Começo de todo PDF de verdade: "%PDF-". Extensão e tipo do navegador não bastam. */
export function pareceUmPdf(inicio: Uint8Array): boolean {
  const assinatura = [0x25, 0x50, 0x44, 0x46, 0x2d];
  return assinatura.every((b, i) => inicio[i] === b);
}

/** Nome seguro para mostrar e para o download: sem caminho, sem caractere de controle. */
export function nomeDeArquivo(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? "";
  const limpo = base
    .replace(/[\p{Cc}"<>|*?:]/gu, "")
    .trim()
    .slice(0, 120);
  if (!limpo) return "material.pdf";
  return /\.pdf$/i.test(limpo) ? limpo : `${limpo}.pdf`;
}

// --- Editor do curso: módulos e estrutura ------------------------------------

export const MAX_MODULOS_CURSO = 60;

export const tituloModuloSchema = z
  .string({ error: "Dê um nome ao módulo." })
  .trim()
  .min(1, "Dê um nome ao módulo.")
  .max(120, "O nome pode ter no máximo 120 caracteres.");

export const tituloAulaSchema = aulaSchema.shape.titulo;

/**
 * Aula criada ou editada pelo editor do curso. Diferente do banco de aulas, o
 * vídeo pode ficar para depois: sem vídeo a aula fica "incompleta" (rascunho) e
 * só fica pronta para o aluno com o vídeo.
 */
export const aulaDoEditorSchema = aulaSchema
  .extend({
    video: z
      .string()
      .trim()
      .optional()
      .transform((v, ctx) => {
        if (!v) return "";
        const id = idDoYoutube(v);
        if (!id) {
          ctx.addIssue({ code: "custom", message: "Link do YouTube não reconhecido. Copie o link do vídeo." });
          return z.NEVER;
        }
        return id;
      }),
    pronta: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
  })
  .omit({ status: true })
  .refine((d) => !d.pronta || d.video !== "", {
    path: ["video"],
    message: "Para a aula ficar pronta para os alunos, cole o link do vídeo.",
  });

/** Uma aula do curso está pronta para o aluno ver? (E, se não, o que falta.) */
export function situacaoDaAula(a: { status: string; videoId: string }): { pronta: boolean; falta: string | null } {
  if (!a.videoId) return { pronta: false, falta: "falta o vídeo" };
  if (a.status !== "PUBLICADO") return { pronta: false, falta: "não está pronta para os alunos" };
  return { pronta: true, falta: null };
}

export type EstruturaCurso = { moduloId: string; aulaIds: string[] }[];

const estruturaSchema = z
  .array(z.object({ moduloId: z.uuid(), aulaIds: z.array(z.uuid()).max(MAX_AULAS_CURSO) }))
  .max(MAX_MODULOS_CURSO);

/**
 * Confere a nova ordem enviada pela tela contra o que existe no banco: os
 * mesmos módulos e as mesmas aulas, cada uma uma vez só (a tela reordena,
 * nunca cria nem tira nada por aqui). `soltas` são aulas antigas do curso
 * ainda sem módulo: podem entrar num módulo, mas não são obrigatórias.
 * Devolve a estrutura limpa ou o erro.
 */
export function conferirEstrutura(
  enviada: unknown,
  noBanco: { modulos: string[]; aulas: string[]; soltas?: string[] },
): { ok: true; estrutura: EstruturaCurso } | { ok: false; erro: string } {
  const v = estruturaSchema.safeParse(enviada);
  if (!v.success) return { ok: false, erro: "Estrutura inválida." };
  const modulos = v.data.map((m) => m.moduloId);
  const aulas = v.data.flatMap((m) => m.aulaIds);
  const semRepetir = (a: string[]) => new Set(a).size === a.length;
  if (
    !semRepetir(modulos) ||
    modulos.length !== noBanco.modulos.length ||
    !noBanco.modulos.every((x) => modulos.includes(x))
  )
    return { ok: false, erro: "Os módulos mudaram enquanto você editava. Recarregue a página." };
  const permitidas = new Set([...noBanco.aulas, ...(noBanco.soltas ?? [])]);
  if (!semRepetir(aulas) || !noBanco.aulas.every((x) => aulas.includes(x)) || !aulas.every((x) => permitidas.has(x)))
    return { ok: false, erro: "As aulas mudaram enquanto você editava. Recarregue a página." };
  return { ok: true, estrutura: v.data };
}
