import { describe, expect, it } from "vitest";
import {
  alternativasParaGravar,
  concursoSchema,
  errosPorCampo,
  formatarPreco,
  lerPreco,
  questaoSchema,
  regraSimuladoSchema,
  rotuloAcesso,
  simuladoSchema,
  slugificar,
} from "./index";

const uuid = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, "0")}`;

const multipla = {
  tipo: "MULTIPLA_ESCOLHA" as const,
  status: "RASCUNHO" as const,
  enunciado: "Assinale a alternativa correta sobre concordância.",
  disciplinaId: uuid(1),
  assuntoIds: [uuid(2)],
  alternativas: [
    { letra: "A" as const, texto: "Primeira", correta: false },
    { letra: "B" as const, texto: "Segunda", correta: true },
    { letra: "C" as const, texto: "Terceira", correta: false },
    { letra: "D" as const, texto: "Quarta", correta: false },
    { letra: "E" as const, texto: "Quinta", correta: false },
  ],
};

const certoErrado = {
  tipo: "CERTO_ERRADO" as const,
  status: "RASCUNHO" as const,
  enunciado: "O verbo haver no sentido de existir é impessoal.",
  disciplinaId: uuid(1),
  gabarito: "C" as const,
};

function erros(entrada: unknown) {
  const r = questaoSchema.safeParse(entrada);
  return r.success ? {} : errosPorCampo(r.error);
}

describe("slugificar", () => {
  it("tira acentos, espaços e símbolos", () => {
    expect(slugificar("  Língua Portuguesa ")).toBe("lingua-portuguesa");
    expect(slugificar("Direito Constitucional (CF/88)")).toBe("direito-constitucional-cf-88");
    expect(slugificar("Ação & Reação")).toBe("acao-reacao");
  });
});

describe("questaoSchema: múltipla escolha", () => {
  it("aceita 5 alternativas com uma correta", () => {
    expect(questaoSchema.safeParse(multipla).success).toBe(true);
  });

  it("aceita 4 alternativas (A a D)", () => {
    expect(questaoSchema.safeParse({ ...multipla, alternativas: multipla.alternativas.slice(0, 4) }).success).toBe(
      true,
    );
  });

  it("recusa nenhuma ou duas corretas", () => {
    const nenhuma = multipla.alternativas.map((a) => ({ ...a, correta: false }));
    const duas = multipla.alternativas.map((a, i) => ({ ...a, correta: i < 2 }));
    expect(erros({ ...multipla, alternativas: nenhuma }).alternativas).toBe(
      "Marque exatamente uma alternativa correta.",
    );
    expect(erros({ ...multipla, alternativas: duas }).alternativas).toBe("Marque exatamente uma alternativa correta.");
  });

  it("recusa 3 ou 6 alternativas", () => {
    expect(erros({ ...multipla, alternativas: multipla.alternativas.slice(0, 3) }).alternativas).toBe(
      "Use 4 ou 5 alternativas.",
    );
  });

  it("recusa letras fora de ordem", () => {
    const trocadas = multipla.alternativas.map((a, i) => (i === 0 ? { ...a, letra: "E" as const } : a));
    expect(erros({ ...multipla, alternativas: trocadas })["alternativas.0.letra"]).toBe("Letras fora de ordem.");
  });

  it("recusa alternativa vazia e textos repetidos", () => {
    const vazia = multipla.alternativas.map((a, i) => (i === 2 ? { ...a, texto: "   " } : a));
    expect(erros({ ...multipla, alternativas: vazia })["alternativas.2.texto"]).toBe("Informe o texto da alternativa.");
    const repetida = multipla.alternativas.map((a, i) => (i === 3 ? { ...a, texto: "primeira" } : a));
    expect(erros({ ...multipla, alternativas: repetida }).alternativas).toBe("Há alternativas com o mesmo texto.");
  });
});

describe("questaoSchema: certo ou errado", () => {
  it("aceita com gabarito C ou E", () => {
    expect(questaoSchema.safeParse(certoErrado).success).toBe(true);
    expect(questaoSchema.safeParse({ ...certoErrado, gabarito: "E" }).success).toBe(true);
  });

  it("exige o gabarito", () => {
    const { gabarito: _, ...sem } = certoErrado;
    expect(erros(sem).gabarito).toBe("Marque se o item é certo ou errado.");
  });

  it("vira duas alternativas C e E, uma correta", () => {
    const q = questaoSchema.parse({ ...certoErrado, gabarito: "E" });
    expect(alternativasParaGravar(q)).toEqual([
      { letra: "C", texto: "Certo", correta: false },
      { letra: "E", texto: "Errado", correta: true },
    ]);
  });
});

describe("questaoSchema: publicar", () => {
  it("rascunho pode ficar sem comentário e sem assunto", () => {
    expect(questaoSchema.safeParse({ ...certoErrado, assuntoIds: [] }).success).toBe(true);
  });

  it("publicar exige comentário e pelo menos um assunto", () => {
    const e = erros({ ...certoErrado, status: "PUBLICADA", assuntoIds: [] });
    expect(e.comentario).toBe("Para publicar, escreva o comentário do gabarito.");
    expect(e.assuntoIds).toBe("Para publicar, escolha pelo menos um assunto.");
  });

  it("publica quando completa", () => {
    const ok = questaoSchema.safeParse({
      ...certoErrado,
      status: "PUBLICADA",
      assuntoIds: [uuid(3)],
      comentario: "Haver no sentido de existir não flexiona.",
    });
    expect(ok.success).toBe(true);
  });

  it("enunciado curto demais é recusado", () => {
    expect(erros({ ...certoErrado, enunciado: "Curto" }).enunciado).toBe(
      "O enunciado precisa de pelo menos 10 caracteres.",
    );
  });
});

describe("origem da questão", () => {
  it("onde caiu é opcional, texto livre e limitado", () => {
    expect(questaoSchema.parse({ ...certoErrado, ondeCaiu: "  CEBRASPE · PF 2021  " }).ondeCaiu).toBe(
      "CEBRASPE · PF 2021",
    );
    expect(erros({ ...certoErrado, ondeCaiu: "x".repeat(201) }).ondeCaiu).toBe("Use no máximo 200 caracteres.");
  });
});

describe("concursoSchema", () => {
  it("exige ao menos uma disciplina, sem repetir", () => {
    const vazio = concursoSchema.safeParse({ nome: "PF Agente", disciplinaIds: [] });
    expect(vazio.success ? {} : errosPorCampo(vazio.error).disciplinaIds).toBe("Escolha pelo menos uma disciplina.");
    expect(concursoSchema.safeParse({ nome: "PF Agente", disciplinaIds: [uuid(1), uuid(1)] }).success).toBe(false);
    expect(concursoSchema.parse({ nome: "PF Agente", disciplinaIds: [uuid(1)] }).status).toBe("RASCUNHO");
  });
});

describe("simuladoSchema", () => {
  it("tempo é opcional e tem limites", () => {
    expect(simuladoSchema.parse({ concursoId: uuid(1), titulo: "Simulado 1" }).tempoMinutos).toBeUndefined();
    expect(simuladoSchema.parse({ concursoId: uuid(1), titulo: "Simulado 1", tempoMinutos: "240" }).tempoMinutos).toBe(
      240,
    );
    expect(simuladoSchema.safeParse({ concursoId: uuid(1), titulo: "Simulado 1", tempoMinutos: "1" }).success).toBe(
      false,
    );
  });
});

describe("regraSimuladoSchema", () => {
  it("precisa pedir pelo menos uma questão e respeita o máximo", () => {
    expect(regraSimuladoSchema.safeParse({ itens: [{ disciplinaId: uuid(1), quantidade: 0 }] }).success).toBe(false);
    expect(regraSimuladoSchema.safeParse({ itens: [{ disciplinaId: uuid(1), quantidade: "10" }] }).success).toBe(true);
    const muitas = [1, 2, 3].map((n) => ({ disciplinaId: uuid(n), quantidade: 100 }));
    expect(regraSimuladoSchema.safeParse({ itens: muitas }).success).toBe(false);
  });
});

describe("preço e acesso do curso", () => {
  it("lê preço em reais nos formatos comuns", () => {
    expect(lerPreco("49,90")).toBe(4990);
    expect(lerPreco("49.90")).toBe(4990);
    expect(lerPreco("R$ 1.234,56")).toBe(123456);
    expect(lerPreco("1.234")).toBe(123400);
    expect(lerPreco("0")).toBe(0);
    expect(lerPreco("")).toBeUndefined();
    expect(lerPreco("abc")).toBeNull();
    expect(lerPreco("12,345")).toBeNull();
  });

  it("formata preço e acesso para o aluno", () => {
    expect(formatarPreco(4990)).toBe("R$ 49,90");
    expect(formatarPreco(0)).toBe("Grátis");
    expect(rotuloAcesso(null)).toBe("Acesso vitalício");
    expect(rotuloAcesso(1)).toBe("1 mês de acesso");
    expect(rotuloAcesso(12)).toBe("12 meses de acesso");
  });

  it("curso: preço vazio = fora do catálogo; acesso vazio = vitalício", () => {
    const base = { nome: "Curso PF", disciplinaIds: ["0199a0b0-0000-7000-8000-000000000001"] };
    const r = concursoSchema.safeParse({ ...base, preco: "", acessoMeses: "" });
    expect(r.success && r.data.preco === undefined && r.data.acessoMeses === undefined).toBe(true);
    const r2 = concursoSchema.safeParse({ ...base, preco: "97,00", acessoMeses: "12" });
    expect(r2.success && r2.data.preco === 9700 && r2.data.acessoMeses === 12).toBe(true);
    expect(concursoSchema.safeParse({ ...base, preco: "dez" }).success).toBe(false);
    expect(concursoSchema.safeParse({ ...base, acessoMeses: "0" }).success).toBe(false);
  });
});
