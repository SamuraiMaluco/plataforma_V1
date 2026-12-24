import { describe, expect, it } from "vitest";
import {
  bannerNoAr,
  dadosMidiaSchema,
  dataDeBrasilia,
  depoimentoSchema,
  nomeDeMidia,
  perfilProfessorSchema,
  tipoDeVideo,
} from "./cadastros";
import { lerTolerante, lista, texto } from "./campos";
import { hrefSeguro, urlVideoIncorporavel } from "./links";
import { DOCUMENTO_PADRAO } from "./padrao";
import { LISTA_TIPOS, lerDocumento, midiasDoDocumento, novaSecao, TIPOS_SECAO, validarDocumento } from "./secoes";
import { lerTema, razaoContraste, TEMA_PADRAO, temaSchema, variaveisDoTema } from "./tema";

const uid = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;

describe("links da personalização", () => {
  it("aceita página do site, âncora, https, mailto e tel", () => {
    for (const ok of [
      "/catalogo",
      "/cursos/123?x=1",
      "#cursos",
      "https://exemplo.com/a",
      "mailto:oi@exemplo.com",
      "tel:+55 21 99999-0000",
    ]) {
      expect(hrefSeguro(ok), ok).toBe(true);
    }
  });
  it("recusa protocolos perigosos e links disfarçados", () => {
    for (const ruim of [
      "javascript:alert(1)",
      "JavaScript:alert(1)",
      "data:text/html,<script>",
      "//golpe.com",
      "/\\golpe.com",
      "https://user:senha@site.com",
      "vbscript:x",
      "#<img>",
      "/a b",
      "",
      `https://${"a".repeat(600)}.com`,
    ]) {
      expect(hrefSeguro(ruim), ruim).toBe(false);
    }
  });
  it("vídeo: só YouTube e Vimeo, convertidos no player", () => {
    expect(urlVideoIncorporavel("https://www.youtube.com/watch?v=dQw4w9WgXcQ")?.src).toBe(
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
    );
    expect(urlVideoIncorporavel("https://youtu.be/dQw4w9WgXcQ")?.id).toBe("dQw4w9WgXcQ");
    expect(urlVideoIncorporavel("https://youtube.com/shorts/dQw4w9WgXcQ")?.vertical).toBe(true);
    expect(urlVideoIncorporavel("https://vimeo.com/123456789")?.src).toBe("https://player.vimeo.com/video/123456789");
    expect(urlVideoIncorporavel("https://vimeo.com/123456789/abcdef1234")?.src).toContain("?h=abcdef1234");
    for (const ruim of [
      "http://youtube.com/watch?v=dQw4w9WgXcQ",
      "https://evil.com/embed/x",
      "https://youtube.com/watch?v=<script>",
      "javascript:x",
    ]) {
      expect(urlVideoIncorporavel(ruim), ruim).toBeNull();
    }
  });
});

describe("campos: estrito e tolerante", () => {
  const campos = {
    titulo: texto("Título", { max: 10, obrigatorio: true, padrao: "Oi" }),
    itens: lista("Itens", { nome: texto("Nome", { max: 5 }) }, { max: 2, rotuloItem: "Item" }),
  };
  it("leitura tolerante: inválido vira padrão, lista cortada no máximo, campo novo ganha padrão", () => {
    expect(
      lerTolerante(campos, {
        titulo: "x".repeat(50),
        itens: [{ nome: "ok" }, { nome: "longo demais" }, { nome: "c" }],
      }),
    ).toEqual({
      titulo: "Oi",
      itens: [{ nome: "ok" }, { nome: "" }],
    });
    expect(lerTolerante(campos, null)).toEqual({ titulo: "Oi", itens: [] });
  });
});

describe("identidade visual", () => {
  it("o padrão é a identidade atual e passa nos contrastes", () => {
    expect(TEMA_PADRAO.cores.acao).toBe("#275c49");
    expect(temaSchema.safeParse({}).success).toBe(true);
    expect(razaoContraste("#ffffff", "#000000")).toBe(21);
  });
  it("recusa combinação sem contraste e diz qual", () => {
    const r = temaSchema.safeParse({
      cores: { acao: "#a8d5c2", destaque: "#dab77a", escuro: "#172d28", claro: "#f5f3ed", texto: "#172d28" },
    });
    expect(r.success).toBe(false);
    expect(r.error?.issues.some((i) => i.path.join(".") === "cores.acao" && /4,5:1/.test(i.message))).toBe(true);
  });
  it("cor fora do formato e CSS disfarçado são recusados; tema inválido publicado volta ao padrão", () => {
    expect(temaSchema.safeParse({ cores: { ...TEMA_PADRAO.cores, acao: "red;}body{display:none" } }).success).toBe(
      false,
    );
    expect(lerTema({ cores: { acao: "url(x)" } })).toEqual(TEMA_PADRAO);
  });
  it("variáveis CSS só com valores validados", () => {
    const v = variaveisDoTema(TEMA_PADRAO);
    for (const valor of Object.values(v))
      expect(valor).toMatch(
        /^(#[0-9a-f]{6}|\d+(\.\d+)?(px)?|none|0 .*rgb\(0 0 0 \/ 0\.\d+\)|var\(--font-(editorial|interface)\))$/,
      );
  });
});

describe("documento da página", () => {
  it("o padrão (página inicial atual) passa na validação estrita", () => {
    const r = validarDocumento(DOCUMENTO_PADRAO);
    expect(r.ok, JSON.stringify(!r.ok && r.erros)).toBe(true);
    expect(DOCUMENTO_PADRAO.secoes.map((s) => s.tipo)).toEqual(["hero", "vitrine", "recursos", "chamada"]);
  });

  it("toda seção nova de cada tipo é lida de volta igual, e as que não pedem escolha passam na validação", () => {
    const precisaEscolher = new Set(["galeria"]); // precisa escolher a imagem
    LISTA_TIPOS.forEach((tipo, n) => {
      const s = novaSecao(tipo, uid(n + 1));
      expect(lerDocumento({ secoes: [s] }).secoes[0]).toEqual(s);
      const r = validarDocumento({ secoes: [s] });
      expect(r.ok, `${tipo}: ${JSON.stringify(!r.ok && r.erros)}`).toBe(!precisaEscolher.has(tipo));
    });
    expect(LISTA_TIPOS.length).toBe(Object.keys(TIPOS_SECAO).length);
  });

  it("leitura tolerante: tipo desconhecido e id repetido são ignorados; nunca lança", () => {
    const doc = lerDocumento({
      secoes: [
        { id: uid(1), tipo: "hero", config: { titulo: 123 } },
        { id: uid(1), tipo: "chamada", config: {} },
        { id: uid(2), tipo: "tipo-de-uma-versao-futura", config: {} },
        { id: "nao-e-uuid", tipo: "texto" },
        null,
      ],
    });
    expect(doc.secoes).toHaveLength(1);
    expect(doc.secoes[0]?.config).toMatchObject({ titulo: "" });
    expect(() => lerDocumento("lixo")).not.toThrow();
  });

  it("validação estrita aponta o campo de cada seção", () => {
    const hero = novaSecao("hero", uid(1));
    const r = validarDocumento({
      secoes: [
        {
          ...hero,
          config: {
            ...hero.config,
            titulo: "",
            botoes: [{ texto: "Ir", href: "javascript:alert(1)", estilo: "principal" }],
          },
        },
        {
          ...novaSecao("indicadores", uid(2)),
          config: {
            ...novaSecao("indicadores", uid(2)).config,
            itens: [{ rotulo: "Aprovados", valor: 10, unidade: "numero", detalhe: "" }],
          },
        },
        {
          ...novaSecao("chamada", uid(3)),
          aparencia: { ...novaSecao("chamada", uid(3)).aparencia, ancora: "Com Espaço" },
        },
      ],
    });
    expect(r.ok).toBe(false);
    const erros = r.ok ? [] : r.erros.map((e) => `${e.secaoId?.slice(-1)}:${e.caminho}`);
    expect(erros).toEqual(
      expect.arrayContaining(["1:titulo", "1:botoes.0.href", "2:fonte", "2:periodo", "3:aparencia.ancora"]),
    );
  });

  it("indicadores: sem números cadastrados é válido (a seção fica oculta); com números exige fonte e período", () => {
    expect(validarDocumento({ secoes: [novaSecao("indicadores", uid(1))] }).ok).toBe(true);
  });

  it("texto formatado passa pela limpeza: script e link perigoso somem", () => {
    const s = novaSecao("texto", uid(1));
    const r = validarDocumento({
      secoes: [
        {
          ...s,
          config: {
            ...s.config,
            conteudo: {
              type: "doc",
              content: [
                { type: "script", text: "alert(1)" },
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "oi", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }] },
                  ],
                },
              ],
            },
          },
        },
      ],
    });
    expect(r.ok).toBe(true);
    const json = JSON.stringify(r.ok && r.documento);
    expect(json).not.toContain("script");
    expect(json).not.toContain("javascript:");
  });

  it("âncora repetida é recusada", () => {
    const a = novaSecao("texto", uid(1));
    const b = novaSecao("texto", uid(2));
    a.aparencia.ancora = "sobre";
    b.aparencia.ancora = "sobre";
    expect(validarDocumento({ secoes: [a, b] }).ok).toBe(false);
  });

  it("campanha: fim antes do início e contagem sem fim são recusados", () => {
    const c = novaSecao("campanha", uid(1));
    const banner = { ...c.config.banners[0], inicio: "2026-12-20T10:00", fim: "2026-12-10T10:00" };
    const r = validarDocumento({
      secoes: [
        { ...c, config: { ...c.config, banners: [banner, { ...banner, inicio: "", fim: "", contagem: true }] } },
      ],
    });
    expect(r.ok ? [] : r.erros.map((e) => e.caminho)).toEqual(["banners.0.fim", "banners.1.fim"]);
  });

  it("acha as mídias citadas", () => {
    const m = midiasDoDocumento({ secoes: [{ config: { imagem: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee" } }] });
    expect(m.has("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee")).toBe(true);
  });
});

describe("cadastros e agendamento do site", () => {
  it("reconhece vídeo pelo começo do arquivo (e recusa o resto)", () => {
    const mp4 = new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const mov = new Uint8Array([0, 0, 0, 0x14, 0x66, 0x74, 0x79, 0x70, 0x71, 0x74, 0x20, 0x20]);
    expect(tipoDeVideo(mp4)).toBe("mp4");
    expect(tipoDeVideo(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1]))).toBe("webm");
    expect(tipoDeVideo(mov)).toBeNull();
    expect(tipoDeVideo(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(tipoDeVideo(new Uint8Array([]))).toBeNull();
  });

  it("depoimento só publica com autorização registrada", () => {
    const base = { nome: "Ana", texto: "Passei!", publicado: true };
    const sem = depoimentoSchema.safeParse(base);
    expect(sem.success).toBe(false);
    expect(sem.error?.issues.map((i) => i.path.join("."))).toEqual(["autorizacaoEm", "autorizacaoComo"]);
    expect(
      depoimentoSchema.safeParse({ ...base, autorizacaoEm: "2026-03-10", autorizacaoComo: "e-mail de 10/03" }).success,
    ).toBe(true);
    expect(depoimentoSchema.safeParse({ ...base, publicado: false }).success).toBe(true);
    expect(depoimentoSchema.safeParse({ nome: "Ana", texto: "x".repeat(601) }).success).toBe(false);
  });

  it("perfil do professor: redes só https, vídeo só YouTube/Vimeo", () => {
    expect(
      perfilProfessorSchema.safeParse({ redes: [{ rede: "instagram", href: "https://instagram.com/x" }] }).success,
    ).toBe(true);
    expect(
      perfilProfessorSchema.safeParse({ redes: [{ rede: "instagram", href: "javascript:alert(1)" }] }).success,
    ).toBe(false);
    expect(perfilProfessorSchema.safeParse({ redes: [{ rede: "site", href: "http://exemplo.com" }] }).success).toBe(
      false,
    );
    expect(perfilProfessorSchema.safeParse({ videoUrl: "https://evil.com/v.mp4" }).success).toBe(false);
    expect(perfilProfessorSchema.safeParse({ videoUrl: "https://youtu.be/dQw4w9WgXcQ" }).success).toBe(true);
  });

  it("dados da mídia: pasta sem caracteres estranhos, foco entre 0 e 100", () => {
    expect(dadosMidiaSchema.safeParse({ nome: "Capa", pasta: "Banners 2026" }).success).toBe(true);
    expect(dadosMidiaSchema.safeParse({ nome: "Capa", pasta: "../etc" }).success).toBe(false);
    expect(dadosMidiaSchema.safeParse({ nome: "Capa", focoX: 120 }).success).toBe(false);
    expect(dadosMidiaSchema.safeParse({ nome: "" }).success).toBe(false);
    expect(nomeDeMidia("foto_da_turma.JPG")).toBe("foto da turma");
    expect(nomeDeMidia('<img src=x onerror="a">.png')).toBe("img src=x onerror=a");
  });

  it("campanha aparece e some pelo horário de Brasília", () => {
    const b = { inicio: "2026-12-24T00:00", fim: "2026-12-26T00:00" };
    // 23/12 23:59 em Brasília = 24/12 02:59 UTC: ainda não começou.
    expect(bannerNoAr(b, new Date("2026-12-24T02:59:00Z"))).toBe(false);
    expect(bannerNoAr(b, new Date("2026-12-24T03:00:00Z"))).toBe(true);
    expect(bannerNoAr(b, new Date("2026-12-26T02:59:59Z"))).toBe(true);
    expect(bannerNoAr(b, new Date("2026-12-26T03:00:00Z"))).toBe(false);
    expect(bannerNoAr({ inicio: "", fim: "" }, new Date())).toBe(true);
    expect(dataDeBrasilia("ontem")).toBeNull();
  });

  it("tema padrão gera exatamente as cores do design system original", () => {
    const v = variaveisDoTema(TEMA_PADRAO);
    expect(v["--color-esmeralda"]).toBe("#275c49");
    expect(v["--color-esmeralda-escuro"]).toBe("#1d4637");
    expect(v["--color-papel-borda"]).toBe("#e4dfd3");
    expect(v["--color-floresta-2"]).toBe("#1f3a33");
    const outro = variaveisDoTema(temaSchema.parse({ cores: { acao: "#1d4ed8" } }));
    expect(outro["--color-esmeralda"]).toBe("#1d4ed8");
    expect(outro["--color-esmeralda-escuro"]).not.toBe("#1d4637");
  });

  it("referências: professor aceita o id do login, sem repetir", () => {
    const d = novaSecao("professores", "00000000-0000-4000-8000-0000000000aa");
    const ok = validarDocumento({
      ...DOCUMENTO_PADRAO,
      secoes: [{ ...d, config: { ...d.config, modo: "manual", professores: ["AbC123xyz"] } }],
    });
    expect(ok.ok).toBe(true);
    const repetido = validarDocumento({
      ...DOCUMENTO_PADRAO,
      secoes: [{ ...d, config: { ...d.config, professores: ["AbC123xyz", "AbC123xyz"] } }],
    });
    expect(repetido.ok).toBe(false);
    const injecao = validarDocumento({
      ...DOCUMENTO_PADRAO,
      secoes: [{ ...d, config: { ...d.config, professores: ["x' OR 1=1 --"] } }],
    });
    expect(injecao.ok).toBe(false);
  });
});
