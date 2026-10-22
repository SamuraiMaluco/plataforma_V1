import { describe, expect, it } from "vitest";
import { extrairTexto, notaSchema } from "./index";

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
});
