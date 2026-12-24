import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  criarPrevia,
  HISTORICO_MAXIMO,
  historicoDaPagina,
  lerPrevia,
  prisma,
  publicarRascunho,
  rascunhoDaPagina,
  restaurarVersao,
  salvarRascunho,
  versaoPublicada,
} from "./index";

// Personalização do Site: rascunho, publicação, isolamento e restauração.
// As páginas reais ("inicio", "global") são compartilhadas; aqui o teste usa uma
// página própria por execução (o serviço aceita qualquer nome; o app só usa as duas).
const pagina = `teste-${randomUUID().slice(0, 8)}` as "inicio";
const admin = "admin-teste";
const doc = (titulo: string) => ({ secoes: [{ titulo }] });

describe.skipIf(!process.env.DATABASE_URL)("versões do site", () => {
  afterAll(async () => {
    await prisma.versaoSite.deleteMany({ where: { pagina } });
    await prisma.previaSite.deleteMany({ where: { autorId: admin } });
  });

  it("rascunho não aparece para o público até publicar; publicar isola as versões", async () => {
    expect(await versaoPublicada(prisma, pagina)).toBeNull();
    const r1 = await salvarRascunho(prisma, pagina, doc("v1"), 0, admin);
    expect(r1).toEqual({ ok: true, revisao: 1 });
    expect(await versaoPublicada(prisma, pagina)).toBeNull();

    const p1 = await publicarRascunho(prisma, pagina, 1, admin, "primeira");
    expect(p1).toMatchObject({ ok: true, numero: 1 });
    expect((await versaoPublicada(prisma, pagina))?.conteudo).toEqual(doc("v1"));

    // Editar o rascunho depois de publicar não muda o que o público vê.
    expect(await salvarRascunho(prisma, pagina, doc("v2-rascunho"), 1, admin)).toEqual({ ok: true, revisao: 2 });
    expect((await versaoPublicada(prisma, pagina))?.conteudo).toEqual(doc("v1"));
    expect((await rascunhoDaPagina(prisma, pagina))?.conteudo).toEqual(doc("v2-rascunho"));
  });

  it("duas abas: a segunda gravação com revisão velha é recusada (conflito)", async () => {
    const atual = (await rascunhoDaPagina(prisma, pagina))?.revisao ?? 0;
    expect(await salvarRascunho(prisma, pagina, doc("aba A"), atual, admin)).toEqual({ ok: true, revisao: atual + 1 });
    expect(await salvarRascunho(prisma, pagina, doc("aba B"), atual, admin)).toEqual({
      ok: false,
      motivo: "conflito",
      revisaoAtual: atual + 1,
    });
    expect((await rascunhoDaPagina(prisma, pagina))?.conteudo).toEqual(doc("aba A"));
  });

  it("publicar exige a revisão validada; duas publicações juntas não criam duas publicadas", async () => {
    const r = (await rascunhoDaPagina(prisma, pagina))?.revisao ?? 0;
    expect(await publicarRascunho(prisma, pagina, r - 1, admin)).toEqual({ ok: false, motivo: "conflito" });
    const [a, b] = await Promise.all([
      publicarRascunho(prisma, pagina, r, admin),
      publicarRascunho(prisma, pagina, r, admin),
    ]);
    expect([a.ok, b.ok]).toEqual([true, true]);
    expect(await prisma.versaoSite.count({ where: { pagina, estado: "PUBLICADA" } })).toBe(1);
    const hist = await historicoDaPagina(prisma, pagina);
    expect(hist.map((h) => h.numero)).toEqual([3, 2, 1]);
    expect(hist[0]?.estado).toBe("PUBLICADA");
  });

  it("restaurar traz a versão para o rascunho, sem publicar", async () => {
    const v1 = (await historicoDaPagina(prisma, pagina)).find((h) => h.numero === 1);
    const r = await restaurarVersao(prisma, pagina, v1?.id ?? "", admin);
    expect(r).toMatchObject({ ok: true, numero: 1 });
    expect((await rascunhoDaPagina(prisma, pagina))?.conteudo).toEqual(doc("v1"));
    expect((await versaoPublicada(prisma, pagina))?.conteudo).toEqual(doc("aba A"));
    expect(await restaurarVersao(prisma, pagina, randomUUID(), admin)).toEqual({ ok: false, motivo: "nao-encontrada" });
  });

  it("o histórico fica limitado", async () => {
    for (let i = 0; i < HISTORICO_MAXIMO + 2; i++) {
      const rev = (await rascunhoDaPagina(prisma, pagina))?.revisao ?? 0;
      await salvarRascunho(prisma, pagina, doc(`lote ${i}`), rev, admin);
      await publicarRascunho(prisma, pagina, rev + 1, admin);
    }
    expect(await prisma.versaoSite.count({ where: { pagina, estado: "ARQUIVADA" } })).toBe(HISTORICO_MAXIMO);
  });

  it("prévia só abre para quem criou e vence", async () => {
    const id = await criarPrevia(prisma, { pagina, conteudo: doc("prévia"), autorId: admin });
    expect((await lerPrevia(prisma, id, admin))?.conteudo).toEqual(doc("prévia"));
    expect(await lerPrevia(prisma, id, "outro-admin")).toBeNull();
    expect(await lerPrevia(prisma, id, admin, new Date(Date.now() + 3 * 60 * 60 * 1000))).toBeNull();
  });
});
