import { z } from "zod";

// Anotações do aluno. O conteúdo é o JSON do editor (Tiptap/ProseMirror).

export const LIMITE_NOTA = 200_000; // caracteres do JSON: muito texto, nada de abuso

export type NoDoEditor = { type?: string; text?: string; content?: NoDoEditor[] };

export const documentoSchema = z
  .looseObject({ type: z.literal("doc"), content: z.array(z.unknown()).optional() })
  .refine((d) => JSON.stringify(d).length <= LIMITE_NOTA, "Esta página ficou grande demais. Divida em duas.");

export const notaSchema = z.object({
  titulo: z.string().trim().min(1, "Dê um título à página.").max(160, "Título com no máximo 160 caracteres."),
  conteudo: documentoSchema,
});

const BLOCOS = new Set(["paragraph", "heading", "listItem", "blockquote", "codeBlock", "horizontalRule"]);

/** Texto puro do documento (para busca e prévia). Feito no servidor: não confia no navegador. */
export function extrairTexto(doc: unknown, limite = 20_000): string {
  const partes: string[] = [];
  const visitar = (no: NoDoEditor) => {
    if (typeof no?.text === "string") partes.push(no.text);
    if (Array.isArray(no?.content)) for (const filho of no.content) visitar(filho);
    if (no?.type && BLOCOS.has(no.type)) partes.push("\n");
  };
  visitar(doc as NoDoEditor);
  return partes
    .join("")
    .replace(/\n{2,}/g, "\n")
    .trim()
    .slice(0, limite);
}

export const DOCUMENTO_VAZIO = { type: "doc", content: [{ type: "paragraph" }] } as const;
