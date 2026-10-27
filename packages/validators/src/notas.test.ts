import { describe, expect, it } from "vitest";
import { contarCaracteres, extrairTexto, limparDocumento, notaSchema } from "./index";

describe("notas", () => {
  it("extrai o texto do documento do editor, um bloco por linha", () => {
    const doc = {
      type: "doc",
      content: [
        { type: "heading", content: [{ type: "text", text: "Crase" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "a + a = " },
            { type: "text", text: "à" },
          ],
        },
        {
          type: "bulletList",
          content: [
            { type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Refiro-me à" }] }] },
          ],
        },
      ],
    };
    expect(extrairTexto(doc)).toBe("Crase\na + a = à\nRefiro-me à");
    // O contador ignora as quebras de linha, como o do editor.
    expect(contarCaracteres(doc)).toBe("Crase".length + "a + a = à".length + "Refiro-me à".length);
  });

  it("recusa documento que não é do editor ou grande demais", () => {
    expect(notaSchema.safeParse({ titulo: "X", conteudo: { type: "html" } }).success).toBe(false);
    const enorme = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "a".repeat(200_001) }] }],
    };
    expect(notaSchema.safeParse({ titulo: "X", conteudo: enorme }).success).toBe(false);
    expect(notaSchema.safeParse({ titulo: "  ", conteudo: { type: "doc" } }).success).toBe(false);
  });

  it("limpeza tira nó desconhecido, atributo estranho e link javascript:", () => {
    const sujo = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          attrs: { onclick: "x()" },
          content: [
            { type: "text", text: "clique", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
            {
              type: "text",
              text: " site",
              marks: [{ type: "link", attrs: { href: "https://exemplo.com", target: "_x" } }, { type: "bold" }],
            },
          ],
        },
        { type: "iframe", attrs: { src: "https://mal.com" } },
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "T" }] },
      ],
    };
    expect(limparDocumento(sujo)).toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "clique" },
            {
              type: "text",
              text: " site",
              marks: [{ type: "link", attrs: { href: "https://exemplo.com" } }, { type: "bold" }],
            },
          ],
        },
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "T" }] },
      ],
    });
    expect(limparDocumento({ type: "html" })).toEqual({ type: "doc", content: [{ type: "paragraph" }] });
  });
});
