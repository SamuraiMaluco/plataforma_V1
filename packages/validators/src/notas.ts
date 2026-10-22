import { z } from "zod";

// Anotações do aluno. O conteúdo é o JSON do editor (Tiptap/ProseMirror).

export const LIMITE_NOTA = 100_000; // caracteres do JSON: umas 30 páginas de texto por página do caderno
export const MAX_PAGINAS_POR_ALUNO = 1000;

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

// --- Limpeza -----------------------------------------------------------------
// O servidor só guarda o que o editor sabe mostrar. Nó, marca ou atributo fora
// desta lista some; link só com http(s) ou mailto (nada de javascript:).

const NOS: Record<string, string[]> = {
  doc: [],
  paragraph: [],
  text: [],
  heading: ["level"],
  bulletList: [],
  orderedList: ["start"],
  listItem: [],
  blockquote: [],
  codeBlock: [],
  hardBreak: [],
  horizontalRule: [],
};
const MARCAS: Record<string, string[]> = {
  bold: [],
  italic: [],
  strike: [],
  underline: [],
  code: [],
  highlight: [],
  link: ["href"],
};
const PROFUNDIDADE_MAXIMA = 40;

type Bruto = Record<string, unknown>;

function atributos(permitidos: string[], attrs: unknown): Bruto | undefined {
  if (!attrs || typeof attrs !== "object" || permitidos.length === 0) return undefined;
  const fonte = attrs as Bruto;
  const limpos: Bruto = {};
  for (const chave of permitidos) {
    const valor = fonte[chave];
    if (chave === "level" && (valor === 2 || valor === 3)) limpos.level = valor;
    if (chave === "start" && typeof valor === "number" && Number.isInteger(valor) && valor >= 0 && valor < 100_000)
      limpos.start = valor;
    if (chave === "href" && typeof valor === "string" && /^(https?:\/\/|mailto:)/i.test(valor.trim()))
      limpos.href = valor.trim().slice(0, 2000);
  }
  return Object.keys(limpos).length > 0 ? limpos : undefined;
}

function limparNo(no: unknown, profundidade: number): Bruto | null {
  if (!no || typeof no !== "object" || profundidade > PROFUNDIDADE_MAXIMA) return null;
  const bruto = no as Bruto;
  const tipo = typeof bruto.type === "string" ? bruto.type : "";
  if (!(tipo in NOS)) return null;
  const limpo: Bruto = { type: tipo };
  const attrs = atributos(NOS[tipo] ?? [], bruto.attrs);
  if (attrs) limpo.attrs = attrs;
  // O editor só usa título nível 2 e 3; outro nível vira 2.
  if (tipo === "heading" && !attrs) limpo.attrs = { level: 2 };
  if (tipo === "text") {
    if (typeof bruto.text !== "string" || bruto.text.length === 0) return null;
    limpo.text = bruto.text;
    if (Array.isArray(bruto.marks)) {
      const marcas = bruto.marks
        .map((m) => {
          const tipoMarca = m && typeof m === "object" ? (m as Bruto).type : null;
          if (typeof tipoMarca !== "string" || !(tipoMarca in MARCAS)) return null;
          const a = atributos(MARCAS[tipoMarca] ?? [], (m as Bruto).attrs);
          // Link sem endereço válido vira texto comum.
          if (tipoMarca === "link" && !a) return null;
          return a ? { type: tipoMarca, attrs: a } : { type: tipoMarca };
        })
        .filter((m): m is NonNullable<typeof m> => m !== null);
      if (marcas.length > 0) limpo.marks = marcas;
    }
    return limpo;
  }
  if (Array.isArray(bruto.content)) {
    const filhos = bruto.content.map((f) => limparNo(f, profundidade + 1)).filter((f): f is Bruto => f !== null);
    if (filhos.length > 0) limpo.content = filhos;
  }
  return limpo;
}

/** Documento só com o que o editor conhece. Raiz inválida vira documento vazio. */
export function limparDocumento(doc: unknown): Bruto {
  const limpo = limparNo(doc, 0);
  return limpo?.type === "doc" ? limpo : { type: "doc", content: [{ type: "paragraph" }] };
}

export const DOCUMENTO_VAZIO = { type: "doc", content: [{ type: "paragraph" }] } as const;
