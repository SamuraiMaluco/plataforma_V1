import { z } from "zod";
import { LETRAS, UFS } from "./conteudo";

// Formato do arquivo de importação de questões (.json). Pensado para ser fácil
// de escrever à mão ou de pedir para uma IA converter um PDF de prova:
// - pode ser uma lista de questões, ou { "origem": {...}, "questoes": [...] };
// - nomes de disciplina e assunto em texto (não ids);
// - tipo é deduzido: com "alternativas" é múltipla escolha, sem é certo/errado.
// Cada questão é validada sozinha: uma errada não impede as outras.

export const MAX_QUESTOES_IMPORTACAO = 2000;
export const MAX_BYTES_IMPORTACAO = 5 * 1024 * 1024;

const texto = (max: number) => z.string().trim().min(1).max(max);

const orgaoObjeto = z.object({
  sigla: texto(20),
  nome: texto(160).optional(),
  esfera: z.enum(["FEDERAL", "ESTADUAL", "MUNICIPAL"], "Esfera deve ser FEDERAL, ESTADUAL ou MUNICIPAL."),
  uf: z.enum(UFS, "UF inválida.").optional(),
});
const bancaObjeto = z.object({ sigla: texto(20), nome: texto(120).optional() });

const origemCampos = {
  banca: z.union([texto(20), bancaObjeto]).optional(),
  orgao: z.union([texto(20), orgaoObjeto]).optional(),
  ano: z.coerce
    .number("Ano inválido.")
    .int("Ano inválido.")
    .min(1980, "Ano inválido.")
    .max(2100, "Ano inválido.")
    .optional(),
};

const alternativa = z.union([texto(5000), z.object({ texto: texto(5000), letra: z.string().optional() })]);

const itemBruto = z.looseObject({
  codigo: z.union([z.string(), z.number()]).optional(),
  tipo: z.string().optional(),
  disciplina: z.string({ error: "Falta a disciplina." }),
  assunto: z.union([z.string(), z.array(z.string())]).optional(),
  enunciado: z.string({ error: "Falta o enunciado." }),
  alternativas: z.array(alternativa).optional(),
  correta: z.union([z.string(), z.boolean()]).optional(),
  // Sinônimo de "correta": muita gente (e muita IA) escreve "gabarito".
  gabarito: z.union([z.string(), z.boolean()]).optional(),
  comentario: z.string().optional(),
  ...origemCampos,
});

export type OrgaoImportado = string | z.infer<typeof orgaoObjeto>;
export type BancaImportada = string | z.infer<typeof bancaObjeto>;

export type QuestaoImportada = {
  indice: number;
  codigo?: string;
  tipo: "MULTIPLA_ESCOLHA" | "CERTO_ERRADO";
  disciplina: string;
  assunto: string[];
  enunciado: string;
  alternativas: { letra: (typeof LETRAS)[number]; texto: string; correta: boolean }[];
  gabarito?: "C" | "E";
  comentario?: string;
  banca?: BancaImportada;
  orgao?: OrgaoImportado;
  ano?: number;
};

export type ErroDeItem = { indice: number; mensagens: string[] };

/** "Sintaxe > Crase", "Sintaxe › Crase" ou ["Sintaxe", "Crase"] viram ["Sintaxe", "Crase"]. */
function caminho(assunto: string | string[] | undefined): string[] {
  const partes = Array.isArray(assunto) ? assunto : (assunto ?? "").split(/\s*[>›/]\s*/);
  return partes
    .map((p) => p.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .slice(0, 3);
}

function gabaritoCertoErrado(valor: string | boolean): "C" | "E" | null {
  if (typeof valor === "boolean") return valor ? "C" : "E";
  const v = valor.trim().toLowerCase();
  if (["c", "certo", "certa", "verdadeiro", "v", "true"].includes(v)) return "C";
  if (["e", "errado", "errada", "falso", "f", "false"].includes(v)) return "E";
  return null;
}

function normalizarItem(bruto: unknown, indice: number, padrao: z.infer<z.ZodObject<typeof origemCampos>>) {
  const v = itemBruto.safeParse(bruto);
  if (!v.success) return { erro: { indice, mensagens: v.error.issues.map((i) => mensagemDoCampo(i)) } };
  const q = v.data;
  const mensagens: string[] = [];
  const correta = q.correta ?? q.gabarito;
  if (correta === undefined) {
    return { erro: { indice, mensagens: ['Falta a resposta certa (campo "correta" ou "gabarito").'] } };
  }

  const disciplina = q.disciplina.trim().replace(/\s+/g, " ");
  if (disciplina.length < 2 || disciplina.length > 80) mensagens.push("Disciplina precisa ter de 2 a 80 caracteres.");
  const enunciado = q.enunciado.trim();
  if (enunciado.length < 10) mensagens.push("Enunciado curto demais (mínimo 10 caracteres).");
  if (enunciado.length > 20000) mensagens.push("Enunciado longo demais (máximo 20000 caracteres).");
  const comentario = q.comentario?.trim() || undefined;
  if (comentario && comentario.length > 20000) mensagens.push("Comentário longo demais.");

  const tipoPedido = q.tipo
    ?.trim()
    .toUpperCase()
    .replace(/[\s/-]+/g, "_");
  const multipla =
    tipoPedido === "MULTIPLA_ESCOLHA" ||
    (tipoPedido !== "CERTO_ERRADO" && Array.isArray(q.alternativas) && q.alternativas.length > 0);

  let alternativas: QuestaoImportada["alternativas"] = [];
  let gabarito: "C" | "E" | undefined;
  if (multipla) {
    // "A) texto", "b. texto", "(C) texto": a letra na frente sai, a ordem já diz qual é.
    const textos = (q.alternativas ?? []).map((a) =>
      (typeof a === "string" ? a : a.texto).trim().replace(/^\(?[A-Ea-e]\s*[).:-]\s+/, ""),
    );
    if (textos.length < 4 || textos.length > 5) mensagens.push("Múltipla escolha precisa de 4 ou 5 alternativas.");
    const letra =
      typeof correta === "string"
        ? correta
            .trim()
            .toUpperCase()
            .replace(/[^A-E]/g, "")
        : "";
    const posicao = LETRAS.indexOf(letra as (typeof LETRAS)[number]);
    if (letra.length !== 1 || posicao < 0 || posicao >= textos.length) {
      mensagens.push(
        `"correta" deve ser a letra da alternativa certa (A a ${LETRAS[Math.max(0, textos.length - 1)]}).`,
      );
    }
    if (new Set(textos.map((t) => t.toLowerCase())).size !== textos.length) {
      mensagens.push("Há alternativas com o mesmo texto.");
    }
    alternativas = textos.map((t, i) => ({
      letra: LETRAS[i] as (typeof LETRAS)[number],
      texto: t,
      correta: i === posicao,
    }));
  } else {
    gabarito = gabaritoCertoErrado(correta) ?? undefined;
    if (!gabarito) mensagens.push('Certo ou errado: "correta" deve ser "C" ou "E" (ou "Certo"/"Errado").');
  }

  if (mensagens.length > 0) return { erro: { indice, mensagens } };
  const codigo = q.codigo === undefined ? undefined : String(q.codigo).trim().slice(0, 120) || undefined;
  return {
    item: {
      indice,
      codigo,
      tipo: multipla ? "MULTIPLA_ESCOLHA" : "CERTO_ERRADO",
      disciplina,
      assunto: caminho(q.assunto),
      enunciado,
      alternativas,
      gabarito,
      comentario,
      banca: q.banca ?? padrao.banca,
      orgao: q.orgao ?? padrao.orgao,
      ano: q.ano ?? padrao.ano,
    } satisfies QuestaoImportada,
  };
}

function mensagemDoCampo(issue: z.core.$ZodIssue): string {
  const campo = issue.path.join(".");
  return campo && !issue.message.startsWith("Falta") ? `${campo}: ${issue.message}` : issue.message;
}

export type Analise = { itens: QuestaoImportada[]; erros: ErroDeItem[]; total: number };

/** Lê o JSON já interpretado. Erro de estrutura geral vira um único erro (indice -1). */
export function analisarArquivo(json: unknown): Analise {
  const lista = Array.isArray(json)
    ? { questoes: json as unknown[], origem: {} }
    : json && typeof json === "object" && Array.isArray((json as { questoes?: unknown }).questoes)
      ? {
          questoes: (json as { questoes: unknown[] }).questoes,
          origem: (json as { origem?: unknown }).origem ?? {},
        }
      : null;
  if (!lista) {
    return {
      itens: [],
      erros: [{ indice: -1, mensagens: ['O arquivo precisa ser uma lista de questões ou ter o campo "questoes".'] }],
      total: 0,
    };
  }
  if (lista.questoes.length === 0) {
    return { itens: [], erros: [{ indice: -1, mensagens: ["O arquivo não tem nenhuma questão."] }], total: 0 };
  }
  if (lista.questoes.length > MAX_QUESTOES_IMPORTACAO) {
    return {
      itens: [],
      erros: [
        { indice: -1, mensagens: [`Máximo de ${MAX_QUESTOES_IMPORTACAO} questões por arquivo. Divida em partes.`] },
      ],
      total: lista.questoes.length,
    };
  }
  const origem = z.object(origemCampos).safeParse(lista.origem);
  if (!origem.success) {
    return {
      itens: [],
      erros: [{ indice: -1, mensagens: origem.error.issues.map((i) => `origem.${mensagemDoCampo(i)}`) }],
      total: lista.questoes.length,
    };
  }
  const itens: QuestaoImportada[] = [];
  const erros: ErroDeItem[] = [];
  lista.questoes.forEach((bruto, i) => {
    const r = normalizarItem(bruto, i, origem.data);
    if (r.erro) erros.push(r.erro);
    else if (r.item) itens.push(r.item);
  });
  return { itens, erros, total: lista.questoes.length };
}

export const opcoesImportacaoSchema = z.object({
  status: z.enum(["RASCUNHO", "PUBLICADA"]).default("RASCUNHO"),
  criarFaltantes: z.boolean().default(true),
  duplicadas: z.enum(["pular", "atualizar"]).default("pular"),
  simuladoId: z.uuid().optional(),
});
export type OpcoesImportacao = z.infer<typeof opcoesImportacaoSchema>;
