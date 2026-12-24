// Campos das seções da Personalização do Site.
//
// Cada tipo de seção descreve seus campos UMA vez com estes construtores. Da mesma
// descrição saem:
//   - a validação estrita (servidor, ao salvar: devolve o erro de cada campo);
//   - a leitura tolerante (ao mostrar: campo inválido ou de versão antiga vira o
//     valor padrão, nunca derruba a página publicada);
//   - o tipo TypeScript da configuração (para o componente que desenha a seção);
//   - o formulário do editor (o painel monta os campos a partir desta descrição).
// Não existe campo de HTML, CSS ou script: só texto, opções fechadas, links
// conferidos e referências a mídias e cursos.

import { z } from "zod";
import { limparDocumento } from "../notas";

import { hrefSeguro, urlVideoIncorporavel } from "./links";

type Base<T> = {
  rotulo: string;
  ajuda?: string;
  padrao: T;
  schema: z.ZodType<T>;
};

export type CampoTexto = Base<string> & { tipo: "texto"; max: number; obrigatorio: boolean; multilinha: boolean };
export type CampoRico = Base<unknown> & { tipo: "rico"; maxCaracteres: number };
export type CampoLink = Base<string> & { tipo: "link" };
export type CampoVideoUrl = Base<string> & { tipo: "videoUrl" };
export type CampoMidia = Base<string | null> & { tipo: "midia"; aceita: "imagem" | "video" };
export type CampoEscolha = Base<string> & { tipo: "escolha"; opcoes: { valor: string; rotulo: string }[] };
export type CampoLiga = Base<boolean> & { tipo: "liga" };
export type CampoNumero = Base<number | null> & { tipo: "numero"; min: number; max: number; passo: number };
export type CampoData = Base<string> & { tipo: "data" };
export type CampoReferencias = Base<string[]> & {
  tipo: "referencias";
  fonte: "cursos" | "professores" | "depoimentos" | "disciplinas";
  max: number;
};
export type CampoLista = Base<Record<string, unknown>[]> & {
  tipo: "lista";
  campos: Record<string, Campo>;
  min: number;
  max: number;
  rotuloItem: string;
};

export type Campo =
  | CampoTexto
  | CampoRico
  | CampoLink
  | CampoVideoUrl
  | CampoMidia
  | CampoEscolha
  | CampoLiga
  | CampoNumero
  | CampoData
  | CampoReferencias
  | CampoLista;

export type Campos = Record<string, Campo>;
export type ValorDe<C> = C extends Base<infer T> ? T : never;
export type ConfigDe<C extends Campos> = { [K in keyof C]: ValorDe<C[K]> };

const uuid = z.uuid();

// --- Construtores -------------------------------------------------------------

export function texto(
  rotulo: string,
  o: { max?: number; obrigatorio?: boolean; multilinha?: boolean; padrao?: string; ajuda?: string } = {},
): CampoTexto {
  const max = o.max ?? 120;
  const base = z.string().trim().max(max, `No máximo ${max} caracteres.`);
  return {
    tipo: "texto",
    rotulo,
    ajuda: o.ajuda,
    max,
    obrigatorio: o.obrigatorio ?? false,
    multilinha: o.multilinha ?? false,
    padrao: o.padrao ?? "",
    schema: o.obrigatorio ? base.min(1, "Preencha este campo.") : base,
  };
}

export function rico(rotulo: string, o: { maxCaracteres?: number; ajuda?: string } = {}): CampoRico {
  const maxCaracteres = o.maxCaracteres ?? 4000;
  return {
    tipo: "rico",
    rotulo,
    ajuda: o.ajuda,
    maxCaracteres,
    padrao: null,
    // Só o que o editor sabe mostrar sobrevive (mesma limpeza das anotações): sem HTML.
    schema: z
      .unknown()
      .transform((v) => (v ? limparDocumento(v) : null))
      .refine((v) => JSON.stringify(v ?? "").length <= maxCaracteres * 8, "Texto longo demais."),
  };
}

export function link(rotulo: string, o: { padrao?: string; ajuda?: string; obrigatorio?: boolean } = {}): CampoLink {
  const base = z.string().trim().max(500);
  return {
    tipo: "link",
    rotulo,
    ajuda: o.ajuda ?? "Página do site (/catalogo), âncora (#cursos), https://, mailto: ou tel:.",
    padrao: o.padrao ?? "",
    schema: base.refine((v) => (v === "" ? !o.obrigatorio : hrefSeguro(v)), "Link não permitido."),
  };
}

export function videoUrl(rotulo: string, o: { ajuda?: string } = {}): CampoVideoUrl {
  return {
    tipo: "videoUrl",
    rotulo,
    ajuda: o.ajuda ?? "Endereço do vídeo no YouTube ou no Vimeo.",
    padrao: "",
    schema: z
      .string()
      .trim()
      .max(300)
      .refine((v) => v === "" || urlVideoIncorporavel(v) !== null, "Só vídeos do YouTube ou do Vimeo."),
  };
}

export function midia(rotulo: string, aceita: "imagem" | "video" = "imagem", ajuda?: string): CampoMidia {
  return { tipo: "midia", rotulo, ajuda, aceita, padrao: null, schema: uuid.nullable() };
}

export function escolha<const V extends string>(
  rotulo: string,
  opcoes: readonly (readonly [V, string])[],
  padrao: NoInfer<V>,
  ajuda?: string,
): Base<V> & { tipo: "escolha"; opcoes: { valor: string; rotulo: string }[] } {
  const valores = opcoes.map(([v]) => v) as [V, ...V[]];
  return {
    tipo: "escolha",
    rotulo,
    ajuda,
    padrao,
    opcoes: opcoes.map(([valor, r]) => ({ valor, rotulo: r })),
    schema: z.enum(valores) as unknown as z.ZodType<V>,
  };
}

export function liga(rotulo: string, padrao = false, ajuda?: string): CampoLiga {
  return { tipo: "liga", rotulo, ajuda, padrao, schema: z.boolean() };
}

export function numero(
  rotulo: string,
  o: { min: number; max: number; passo?: number; padrao?: number | null; ajuda?: string },
): CampoNumero {
  return {
    tipo: "numero",
    rotulo,
    ajuda: o.ajuda,
    min: o.min,
    max: o.max,
    passo: o.passo ?? 1,
    padrao: o.padrao ?? null,
    schema: z.number().finite().min(o.min, `Mínimo ${o.min}.`).max(o.max, `Máximo ${o.max}.`).nullable(),
  };
}

/** Data e hora local de Brasília no formato do campo do navegador (AAAA-MM-DDTHH:MM). */
export function data(rotulo: string, ajuda?: string): CampoData {
  return {
    tipo: "data",
    rotulo,
    ajuda,
    padrao: "",
    schema: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data inválida.")]),
  };
}

export function referencias(
  rotulo: string,
  fonte: CampoReferencias["fonte"],
  max = 12,
  ajuda?: string,
): CampoReferencias {
  // Professores são contas (id do login, não uuid); o resto é uuid.
  const id = fonte === "professores" ? z.string().regex(/^[A-Za-z0-9_-]{1,64}$/) : uuid;
  return {
    tipo: "referencias",
    rotulo,
    ajuda,
    fonte,
    max,
    padrao: [],
    schema: z
      .array(id)
      .max(max)
      .refine((v) => new Set(v).size === v.length, "Item repetido."),
  };
}

export function lista<C extends Campos>(
  rotulo: string,
  campos: C,
  o: { min?: number; max: number; rotuloItem: string; ajuda?: string; padrao?: ConfigDe<C>[] },
): Base<ConfigDe<C>[]> & Omit<CampoLista, keyof Base<unknown>> {
  const item = schemaEstrito(campos);
  const min = o.min ?? 0;
  return {
    tipo: "lista",
    rotulo,
    ajuda: o.ajuda,
    campos,
    min,
    max: o.max,
    rotuloItem: o.rotuloItem,
    padrao: o.padrao ?? [],
    schema: z
      .array(item)
      .min(min, min === 1 ? "Inclua ao menos um item." : `Inclua ao menos ${min} itens.`)
      .max(o.max, `No máximo ${o.max} itens.`) as unknown as z.ZodType<ConfigDe<C>[]>,
  };
}

// --- Validação e leitura ------------------------------------------------------

/** Validação estrita (ao salvar): todos os campos, com mensagem por campo. */
export function schemaEstrito<C extends Campos>(campos: C): z.ZodType<ConfigDe<C>> {
  const forma: Record<string, z.ZodType> = {};
  for (const [k, c] of Object.entries(campos)) forma[k] = (c.schema as z.ZodType<unknown>).default(c.padrao);
  return z.object(forma) as unknown as z.ZodType<ConfigDe<C>>;
}

/**
 * Leitura tolerante (ao mostrar): o que não passar na validação vira o padrão do
 * campo. Configuração antiga, campo novo que ainda não existia ou valor corrompido
 * nunca derrubam a página publicada.
 */
export function lerTolerante<C extends Campos>(campos: C, bruto: unknown): ConfigDe<C> {
  const fonte = bruto && typeof bruto === "object" ? (bruto as Record<string, unknown>) : {};
  const saida: Record<string, unknown> = {};
  for (const [k, c] of Object.entries(campos)) {
    if (c.tipo === "lista") {
      const itens = Array.isArray(fonte[k]) ? (fonte[k] as unknown[]) : (c.padrao as unknown[]);
      saida[k] = itens.slice(0, c.max).map((i) => lerTolerante(c.campos, i));
      continue;
    }
    const r = c.schema.safeParse(fonte[k] === undefined ? c.padrao : fonte[k]);
    saida[k] = r.success ? r.data : c.padrao;
  }
  return saida as ConfigDe<C>;
}
