import { describe, expect, it } from "vitest";
import { analisarArquivo } from "./index";

const me = {
  disciplina: "Língua Portuguesa",
  assunto: "Sintaxe > Crase",
  enunciado: "Assinale a alternativa em que o acento grave está correto.",
  alternativas: ["Vou à escola.", "Fui à pé.", "Cheguei à uma conclusão.", "Refiro-me à você.", "Assisti à filmes."],
  correta: "a",
  comentario: "Antes de palavra feminina que aceita artigo.",
};

describe("importação de questões", () => {
  it("aceita lista simples e deduz o tipo", () => {
    const r = analisarArquivo([
      me,
      { disciplina: "Direito", enunciado: "A CF/88 é rígida quanto à reforma.", correta: "Certo" },
    ]);
    expect(r.erros).toEqual([]);
    expect(r.itens[0]?.tipo).toBe("MULTIPLA_ESCOLHA");
    expect(r.itens[0]?.assunto).toEqual(["Sintaxe", "Crase"]);
    expect(r.itens[0]?.alternativas.find((a) => a.correta)?.letra).toBe("A");
    expect(r.itens[1]?.tipo).toBe("CERTO_ERRADO");
    expect(r.itens[1]?.gabarito).toBe("C");
  });

  it("onde caiu: do arquivo para todas, a questão pode trocar", () => {
    const r = analisarArquivo({
      ondeCaiu: "CEBRASPE · PF 2021",
      questoes: [me, { ...me, enunciado: `${me.enunciado} (2)`, ondeCaiu: "FGV · TJSP 2023" }],
    });
    expect(r.itens.map((i) => i.ondeCaiu)).toEqual(["CEBRASPE · PF 2021", "FGV · TJSP 2023"]);
  });

  it("arquivo no formato antigo (banca, órgão, ano) vira o texto de onde caiu", () => {
    const r = analisarArquivo({
      origem: { banca: "CEBRASPE", orgao: { sigla: "TJ", uf: "SP", esfera: "ESTADUAL" }, ano: 2021 },
      questoes: [
        me,
        { ...me, enunciado: `${me.enunciado} (2)`, ano: 2019 },
        { ...me, enunciado: `${me.enunciado} (3)`, ondeCaiu: "Inédita da equipe" },
      ],
    });
    expect(r.itens.map((i) => i.ondeCaiu)).toEqual([
      "CEBRASPE · TJ-SP · 2021",
      "CEBRASPE · TJ-SP · 2019",
      "Inédita da equipe",
    ]);
  });
  it("uma questão errada não derruba as outras, e o erro diz qual e por quê", () => {
    const r = analisarArquivo([me, { ...me, correta: "F" }, { ...me, alternativas: ["a", "b"] }, { enunciado: "x" }]);
    expect(r.itens).toHaveLength(1);
    expect(r.erros.map((e) => e.indice)).toEqual([1, 2, 3]);
    expect(r.erros[0]?.mensagens.join()).toMatch(/letra da alternativa certa/);
    expect(r.erros[1]?.mensagens.join()).toMatch(/4 ou 5 alternativas/);
    expect(r.erros[2]?.mensagens.join()).toMatch(/Falta a disciplina/);
  });

  it("recusa estrutura errada e arquivo grande demais por inteiro", () => {
    expect(analisarArquivo({ x: 1 }).erros[0]?.indice).toBe(-1);
    expect(analisarArquivo(Array.from({ length: 2001 }, () => me)).erros[0]?.mensagens[0]).toMatch(/Máximo/);
  });

  it('aceita "gabarito" no lugar de "correta" e tira a letra da frente das alternativas', () => {
    const r = analisarArquivo([
      { ...me, correta: undefined, gabarito: "b", alternativas: ["A) Um", "B) Dois", "(C) Três", "d. Quatro"] },
    ]);
    expect(r.erros).toEqual([]);
    expect(r.itens[0]?.alternativas.map((a) => a.texto)).toEqual(["Um", "Dois", "Três", "Quatro"]);
    expect(r.itens[0]?.alternativas.find((a) => a.correta)?.letra).toBe("B");
  });
});
