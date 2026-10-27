import { describe, expect, it } from "vitest";
import { aulaSchema, idDoYoutube, nomeDeArquivo, pareceUmPdf } from "./index";

const ID = "dQw4w9WgXcQ";

describe("aulas", () => {
  it("reconhece os formatos de link do YouTube", () => {
    for (const link of [
      ID,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?si=abc`,
      `https://www.youtube.com/watch?v=${ID}&t=42s`,
      `youtube.com/watch?v=${ID}`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/embed/${ID}`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://www.youtube.com/live/${ID}?feature=share`,
    ]) {
      expect(idDoYoutube(link), link).toBe(ID);
    }
  });

  it("recusa o que não é vídeo do YouTube", () => {
    for (const link of [
      "",
      "https://vimeo.com/12345",
      `https://evil.com/watch?v=${ID}`,
      `https://youtube.com.evil.com/watch?v=${ID}`,
      "https://www.youtube.com/watch?v=curto",
      "https://www.youtube.com/@canal",
      "javascript:alert(1)",
    ]) {
      expect(idDoYoutube(link), link).toBeNull();
    }
  });

  it("valida a aula e guarda só o id do vídeo", () => {
    const r = aulaSchema.safeParse({
      titulo: "Crase: regra geral",
      disciplinaId: "0199a0b0-0000-7000-8000-000000000001",
      assuntoId: "",
      video: `https://youtu.be/${ID}`,
      duracaoMinutos: "18",
    });
    expect(r.success).toBe(true);
    expect(r.data?.video).toBe(ID);
    expect(r.data?.duracaoMinutos).toBe(18);
    expect(r.data?.assuntoId).toBeUndefined();
    expect(r.data?.status).toBe("RASCUNHO");

    const ruim = aulaSchema.safeParse({ titulo: "x", disciplinaId: "nao", video: "https://vimeo.com/1" });
    expect(ruim.success).toBe(false);
    const campos = ruim.error?.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(["titulo", "disciplinaId", "video"]));
  });

  it("confere a assinatura do PDF e limpa o nome do arquivo", () => {
    expect(pareceUmPdf(new TextEncoder().encode("%PDF-1.7\n"))).toBe(true);
    expect(pareceUmPdf(new TextEncoder().encode("<html>"))).toBe(false);
    expect(nomeDeArquivo("C:\\Users\\x\\Apostila Crase.pdf")).toBe("Apostila Crase.pdf");
    expect(nomeDeArquivo('../../etc/"pass"\u0000wd')).toBe("passwd.pdf");
    expect(nomeDeArquivo("")).toBe("material.pdf");
  });
});
