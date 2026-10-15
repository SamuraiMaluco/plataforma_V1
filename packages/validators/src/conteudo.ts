import { z } from "zod";

// Schemas do conteúdo (fase 1). O servidor valida TUDO de novo antes de gravar;
// o banco ainda tem as próprias travas (uma correta por questão, nomes únicos).

const id = z.uuid("Selecione uma opção válida.");
const texto = (min: number, max: number, nomeCampo: string) =>
  z
    .string()
    .trim()
    .min(min, min <= 1 ? `Informe ${nomeCampo}.` : `${capitalizar(nomeCampo)} precisa de pelo menos ${min} caracteres.`)
    .max(max, `${capitalizar(nomeCampo)} pode ter no máximo ${max} caracteres.`);

function capitalizar(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const UFS = [
  "AC",
  "AL",
  "AP",
  "AM",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MT",
  "MS",
  "MG",
  "PA",
  "PB",
  "PR",
  "PE",
  "PI",
  "RJ",
  "RN",
  "RS",
  "RO",
  "RR",
  "SC",
  "SP",
  "SE",
  "TO",
] as const;

export const ESFERAS = ["FEDERAL", "ESTADUAL", "MUNICIPAL"] as const;
export const TIPOS_QUESTAO = ["MULTIPLA_ESCOLHA", "CERTO_ERRADO"] as const;
export const STATUS_QUESTAO = ["RASCUNHO", "PUBLICADA", "ANULADA", "DESATUALIZADA"] as const;
export const STATUS_PUBLICACAO = ["RASCUNHO", "PUBLICADO"] as const;
export const LETRAS = ["A", "B", "C", "D", "E"] as const;

export const ROTULO_ESFERA: Record<(typeof ESFERAS)[number], string> = {
  FEDERAL: "Federal",
  ESTADUAL: "Estadual",
  MUNICIPAL: "Municipal",
};
export const ROTULO_TIPO: Record<(typeof TIPOS_QUESTAO)[number], string> = {
  MULTIPLA_ESCOLHA: "Múltipla escolha",
  CERTO_ERRADO: "Certo ou errado",
};
export const ROTULO_PUBLICACAO: Record<(typeof STATUS_PUBLICACAO)[number], string> = {
  RASCUNHO: "Rascunho",
  PUBLICADO: "Publicado",
};
export const ROTULO_STATUS: Record<(typeof STATUS_QUESTAO)[number], string> = {
  RASCUNHO: "Rascunho",
  PUBLICADA: "Publicada",
  ANULADA: "Anulada",
  DESATUALIZADA: "Desatualizada",
};

// --- Cadastros simples ------------------------------------------------------

export const disciplinaSchema = z.object({ nome: texto(2, 80, "o nome") });

export const assuntoSchema = z.object({
  nome: texto(2, 120, "o nome"),
  disciplinaId: id,
  // Vazio = assunto na raiz da disciplina.
  paiId: id.optional(),
});

export const bancaSchema = z.object({
  nome: texto(2, 120, "o nome"),
  sigla: texto(2, 20, "a sigla").transform((s) => s.toUpperCase()),
});

export const orgaoSchema = z
  .object({
    nome: texto(2, 160, "o nome"),
    sigla: texto(2, 20, "a sigla").transform((s) => s.toUpperCase()),
    esfera: z.enum(ESFERAS, "Escolha a esfera."),
    uf: z.enum(UFS, "Escolha uma UF válida.").optional(),
  })
  .superRefine((o, ctx) => {
    if (o.esfera === "FEDERAL" && o.uf) {
      ctx.addIssue({ code: "custom", path: ["uf"], message: "Órgão federal não tem UF." });
    }
    if (o.esfera !== "FEDERAL" && !o.uf) {
      ctx.addIssue({ code: "custom", path: ["uf"], message: "Informe a UF do órgão." });
    }
  });

const ano = z.coerce
  .number("Informe o ano.")
  .int("Ano inválido.")
  .min(1980, "Ano inválido.")
  .max(2100, "Ano inválido.");

// --- Concurso e simulado -----------------------------------------------------

export const concursoSchema = z.object({
  nome: texto(3, 120, "o nome"),
  descricao: z.string().trim().max(2000, "A descrição pode ter no máximo 2000 caracteres.").optional(),
  status: z.enum(STATUS_PUBLICACAO).default("RASCUNHO"),
  // As disciplinas do edital, na ordem. Filtram o banco na hora de montar simulado.
  disciplinaIds: z
    .array(id)
    .min(1, "Escolha pelo menos uma disciplina.")
    .max(40, "Use no máximo 40 disciplinas.")
    .refine((ids) => new Set(ids).size === ids.length, "Disciplina repetida."),
});

export const simuladoSchema = z.object({
  concursoId: id,
  titulo: texto(3, 120, "o título"),
  descricao: z.string().trim().max(2000, "A descrição pode ter no máximo 2000 caracteres.").optional(),
  // Vazio = sem tempo limite.
  tempoMinutos: z.coerce
    .number("Tempo inválido.")
    .int("Tempo inválido.")
    .min(5, "Mínimo de 5 minutos.")
    .max(600, "Máximo de 600 minutos.")
    .optional(),
});

export const MAX_QUESTOES_SIMULADO = 200;

/** "Gerar por regra": quantas questões sortear de cada disciplina (e, se quiser, de um assunto). */
export const regraSimuladoSchema = z.object({
  itens: z
    .array(
      z.object({
        disciplinaId: id,
        assuntoId: id.optional(),
        quantidade: z.coerce
          .number()
          .int("Quantidade inválida.")
          .min(0, "Quantidade inválida.")
          .max(100, "No máximo 100."),
      }),
    )
    .min(1)
    .refine((itens) => itens.some((i) => i.quantidade > 0), "Peça pelo menos uma questão.")
    .refine(
      (itens) => itens.reduce((t, i) => t + i.quantidade, 0) <= MAX_QUESTOES_SIMULADO,
      `Um simulado tem no máximo ${MAX_QUESTOES_SIMULADO} questões.`,
    ),
});

// --- Questão -----------------------------------------------------------------

const alternativaSchema = z.object({
  letra: z.enum(LETRAS),
  texto: texto(1, 5000, "o texto da alternativa"),
  correta: z.boolean(),
});

const camposComuns = {
  status: z.enum(STATUS_QUESTAO),
  enunciado: texto(10, 20000, "o enunciado"),
  comentario: z.string().trim().max(20000, "O comentário pode ter no máximo 20000 caracteres.").optional(),
  disciplinaId: id,
  assuntoIds: z.array(id).max(10, "Use no máximo 10 assuntos.").default([]),
  // Etiqueta de origem (de onde a questão veio). Tudo opcional: inédita não tem.
  bancaId: id.optional(),
  orgaoId: id.optional(),
  ano: ano.optional(),
};

export const questaoSchema = z
  .discriminatedUnion("tipo", [
    z.object({
      tipo: z.literal("MULTIPLA_ESCOLHA"),
      ...camposComuns,
      alternativas: z.array(alternativaSchema).min(4, "Use 4 ou 5 alternativas.").max(5, "Use 4 ou 5 alternativas."),
    }),
    z.object({
      tipo: z.literal("CERTO_ERRADO"),
      ...camposComuns,
      gabarito: z.enum(["C", "E"], "Marque se o item é certo ou errado."),
    }),
  ])
  .superRefine((q, ctx) => {
    if (q.tipo === "MULTIPLA_ESCOLHA") {
      // Letras em ordem, sem pular: A, B, C, D (, E).
      q.alternativas.forEach((a, i) => {
        if (a.letra !== LETRAS[i]) {
          ctx.addIssue({ code: "custom", path: ["alternativas", i, "letra"], message: "Letras fora de ordem." });
        }
      });
      const corretas = q.alternativas.filter((a) => a.correta).length;
      if (corretas !== 1) {
        ctx.addIssue({ code: "custom", path: ["alternativas"], message: "Marque exatamente uma alternativa correta." });
      }
      const textos = q.alternativas.map((a) => a.texto.toLowerCase());
      if (new Set(textos).size !== textos.length) {
        ctx.addIssue({ code: "custom", path: ["alternativas"], message: "Há alternativas com o mesmo texto." });
      }
    }
    if (new Set(q.assuntoIds).size !== q.assuntoIds.length) {
      ctx.addIssue({ code: "custom", path: ["assuntoIds"], message: "Assunto repetido." });
    }
    // Rascunho pode ficar incompleto; para o aluno ver, precisa estar completo.
    if (q.status === "PUBLICADA") {
      if (!q.comentario) {
        ctx.addIssue({
          code: "custom",
          path: ["comentario"],
          message: "Para publicar, escreva o comentário do gabarito.",
        });
      }
      if (q.assuntoIds.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["assuntoIds"],
          message: "Para publicar, escolha pelo menos um assunto.",
        });
      }
    }
  });

export type QuestaoEntrada = z.input<typeof questaoSchema>;
export type QuestaoValida = z.output<typeof questaoSchema>;

/** As alternativas exatamente como vão para o banco. Certo/errado vira C e E. */
export function alternativasParaGravar(q: QuestaoValida) {
  if (q.tipo === "CERTO_ERRADO") {
    return [
      { letra: "C", texto: "Certo", correta: q.gabarito === "C" },
      { letra: "E", texto: "Errado", correta: q.gabarito === "E" },
    ];
  }
  return q.alternativas.map((a) => ({ letra: a.letra, texto: a.texto, correta: a.correta }));
}

// --- Aluno -------------------------------------------------------------------

/** O que o aluno manda ao responder. Certo ou errado usa as letras C e E. */
export const respostaSchema = z.object({
  questaoId: z.uuid("Questão inválida."),
  letra: z.enum(LETRAS, "Escolha uma alternativa."),
});

export const SITUACOES = ["todas", "nao-resolvidas", "erradas"] as const;
export const ROTULO_SITUACAO: Record<(typeof SITUACOES)[number], string> = {
  todas: "Todas",
  "nao-resolvidas": "Que não resolvi",
  erradas: "Que já errei",
};
