import { describe, expect, it } from "vitest";
import {
  aulaDoEditorSchema,
  aulaSchema,
  conferirEstrutura,
  idDoYoutube,
  nomeDeArquivo,
  pareceUmPdf,
  situacaoDaAula,
  tituloModuloSchema,
} from "./index";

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

describe("editor do curso", () => {
  const u = (n: number) => `0190f0a0-0000-7000-8000-${String(n).padStart(12, "0")}`;

  it("aula do editor: vídeo pode faltar, mas pronta exige vídeo", () => {
    const base = { titulo: "Crase", disciplinaId: u(1) };
    expect(aulaDoEditorSchema.parse({ ...base }).video).toBe("");
    expect(aulaDoEditorSchema.parse({ ...base, video: "https://youtu.be/dQw4w9WgXcQ", pronta: "on" })).toMatchObject({
      video: "dQw4w9WgXcQ",
      pronta: true,
    });
    const r = aulaDoEditorSchema.safeParse({ ...base, pronta: "on" });
    expect(r.success).toBe(false);
    expect(aulaDoEditorSchema.safeParse({ ...base, video: "https://exemplo.com/video" }).success).toBe(false);
  });

  it("situação da aula: pronta só com vídeo e publicada", () => {
    expect(situacaoDaAula({ status: "PUBLICADO", videoId: "abc" })).toEqual({ pronta: true, falta: null });
    expect(situacaoDaAula({ status: "PUBLICADO", videoId: "" }).falta).toBe("falta o vídeo");
    expect(situacaoDaAula({ status: "RASCUNHO", videoId: "abc" }).pronta).toBe(false);
  });

  it("estrutura: aceita só reordenar o que já existe", () => {
    const banco = { modulos: [u(1), u(2)], aulas: [u(10), u(11), u(12)] };
    const nova = [
      { moduloId: u(2), aulaIds: [u(12), u(10)] },
      { moduloId: u(1), aulaIds: [u(11)] },
    ];
    expect(conferirEstrutura(nova, banco)).toEqual({ ok: true, estrutura: nova });
    // Aula faltando, repetida ou de fora; módulo de fora.
    expect(
      conferirEstrutura(
        [
          { moduloId: u(1), aulaIds: [u(10), u(11)] },
          { moduloId: u(2), aulaIds: [] },
        ],
        banco,
      ).ok,
    ).toBe(false);
    expect(
      conferirEstrutura(
        [
          { moduloId: u(1), aulaIds: [u(10), u(10), u(11), u(12)] },
          { moduloId: u(2), aulaIds: [] },
        ],
        banco,
      ).ok,
    ).toBe(false);
    expect(
      conferirEstrutura(
        [
          { moduloId: u(1), aulaIds: [u(10), u(11), u(12), u(13)] },
          { moduloId: u(2), aulaIds: [] },
        ],
        banco,
      ).ok,
    ).toBe(false);
    expect(
      conferirEstrutura(
        [
          { moduloId: u(3), aulaIds: [u(10), u(11), u(12)] },
          { moduloId: u(2), aulaIds: [] },
        ],
        banco,
      ).ok,
    ).toBe(false);
    expect(conferirEstrutura("lixo", banco).ok).toBe(false);
    // Aula antiga sem módulo pode entrar num módulo (mas não é obrigatória).
    const comSolta = { ...banco, soltas: [u(13)] };
    expect(
      conferirEstrutura(
        [
          { moduloId: u(1), aulaIds: [u(10), u(11), u(12), u(13)] },
          { moduloId: u(2), aulaIds: [] },
        ],
        comSolta,
      ).ok,
    ).toBe(true);
    expect(conferirEstrutura(nova, comSolta).ok).toBe(true);
  });

  it("título do módulo", () => {
    expect(tituloModuloSchema.safeParse("  ").success).toBe(false);
    expect(tituloModuloSchema.parse("  Introdução ")).toBe("Introdução");
    expect(tituloModuloSchema.safeParse("x".repeat(121)).success).toBe(false);
  });
});
