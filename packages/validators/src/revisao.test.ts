import { describe, expect, it } from "vitest";
import { revisarQuestao } from "./index";

const boa = {
  tipo: "MULTIPLA_ESCOLHA" as const,
  enunciado: "Assinale a alternativa correta sobre crase.",
  comentario: "Antes de palavra feminina que aceita artigo.",
  alternativas: ["Vou à escola.", "Fui à pé.", "Cheguei à uma conclusão.", "Refiro-me à você."].map((texto, i) => ({
    letra: "ABCD"[i] as string,
    texto,
    correta: i === 0,
  })),
  assuntos: 1,
};

describe("revisão antes de publicar", () => {
  it("questão completa e limpa: nada a corrigir", () => {
    expect(revisarQuestao(boa)).toEqual({ bloqueios: [], avisos: [] });
  });

  it("sem comentário, sem assunto ou sem gabarito: não publica", () => {
    const r = revisarQuestao({
      ...boa,
      comentario: " ",
      assuntos: 0,
      alternativas: boa.alternativas.map((a) => ({ ...a, correta: false })),
    });
    expect(r.bloqueios).toEqual([
      "Falta o comentário do gabarito.",
      "Falta o assunto.",
      "Precisa de exatamente uma alternativa correta.",
    ]);
  });

  it("aponta sinais de texto mal convertido sem impedir publicar", () => {
    const r = revisarQuestao({
      ...boa,
      enunciado: "12) Sobre a concor-\nrência, Ã© correto afirmar.  Gabarito: A",
      alternativas: boa.alternativas.map((a, i) => (i === 1 ? { ...a, texto: `B) ${a.texto}` } : a)),
    });
    expect(r.bloqueios).toEqual([]);
    expect(r.avisos.join(" | ")).toMatch(/Alternativa B: começa com uma letra/);
    expect(r.avisos.join(" | ")).toMatch(/acentuação quebrada/);
    expect(r.avisos.join(" | ")).toMatch(/palavra cortada/);
    expect(r.avisos.join(" | ")).toMatch(/conter a resposta/);
    expect(r.avisos.join(" | ")).toMatch(/número da questão/);
  });
});
