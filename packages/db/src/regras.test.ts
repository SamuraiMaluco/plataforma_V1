import { randomUUID } from "node:crypto";
import { analisarArquivo } from "@app/validators";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  cancelarPedido,
  confirmarPedido,
  criarPedido,
  importarQuestoes,
  prisma,
  registrarAcao,
  somarMeses,
} from "./index";

// Testes das regras que vivem NO BANCO (índices e chaves), contra um Postgres de
// verdade. Sem DATABASE_URL (ex.: job de lint da CI) eles são pulados.
// Cada execução usa um sufixo próprio e apaga o que criou no final.

const temBanco = Boolean(process.env.DATABASE_URL);
const sufixo = randomUUID().slice(0, 8);

describe.skipIf(!temBanco)("regras do banco", () => {
  let autorId: string;
  let disciplinaId: string;

  beforeAll(async () => {
    const autor = await prisma.user.create({
      data: { id: `teste-${sufixo}`, name: "Teste", email: `regras-${sufixo}@teste.local`, papel: "ADMIN" },
    });
    autorId = autor.id;
    const disciplina = await prisma.disciplina.create({
      data: { nome: `Português ${sufixo}`, slug: `portugues-${sufixo}` },
    });
    disciplinaId = disciplina.id;
  });

  afterAll(async () => {
    await prisma.pedido.deleteMany({ where: { usuarioId: autorId } });
    await prisma.matricula.deleteMany({ where: { usuarioId: autorId } });
    await prisma.simulado.deleteMany({ where: { concurso: { slug: { endsWith: sufixo } } } });
    await prisma.concurso.deleteMany({ where: { slug: { endsWith: sufixo } } });
    await prisma.questao.deleteMany({ where: { criadoPorId: autorId } });
    // Filhos antes dos pais (a árvore usa RESTRICT).
    await prisma.assunto.deleteMany({ where: { disciplinaId, NOT: { paiId: null } } });
    await prisma.assunto.deleteMany({ where: { disciplinaId } });
    await prisma.disciplina.deleteMany({ where: { slug: { endsWith: sufixo } } });
    await prisma.user.delete({ where: { id: autorId } });
    await prisma.$disconnect();
  });

  function novaQuestao() {
    return prisma.questao.create({
      data: { tipo: "CERTO_ERRADO", enunciado: "Item de teste.", disciplinaId, criadoPorId: autorId },
    });
  }

  it("não aceita duas alternativas corretas na mesma questão", async () => {
    const q = await novaQuestao();
    await prisma.alternativa.create({ data: { questaoId: q.id, letra: "C", texto: "Certo", correta: true } });
    await expect(
      prisma.alternativa.create({ data: { questaoId: q.id, letra: "E", texto: "Errado", correta: true } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("aceita várias alternativas erradas e uma certa", async () => {
    const q = await novaQuestao();
    await prisma.alternativa.createMany({
      data: [
        { questaoId: q.id, letra: "A", texto: "a", correta: false },
        { questaoId: q.id, letra: "B", texto: "b", correta: true },
        { questaoId: q.id, letra: "C", texto: "c", correta: false },
      ],
    });
    expect(await prisma.alternativa.count({ where: { questaoId: q.id } })).toBe(3);
  });

  it("não repete a letra na mesma questão", async () => {
    const q = await novaQuestao();
    await prisma.alternativa.create({ data: { questaoId: q.id, letra: "A", texto: "a" } });
    await expect(
      prisma.alternativa.create({ data: { questaoId: q.id, letra: "A", texto: "a2" } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("não repete assunto na raiz, mas permite o mesmo nome em pais diferentes", async () => {
    const raiz = { nome: "Concordância", slug: "concordancia", disciplinaId };
    const a = await prisma.assunto.create({ data: raiz });
    await expect(prisma.assunto.create({ data: raiz })).rejects.toMatchObject({ code: "P2002" });

    const b = await prisma.assunto.create({ data: { nome: "Regência", slug: "regencia", disciplinaId } });
    await prisma.assunto.create({
      data: { nome: "Casos especiais", slug: "casos-especiais", disciplinaId, paiId: a.id },
    });
    await prisma.assunto.create({
      data: { nome: "Casos especiais", slug: "casos-especiais", disciplinaId, paiId: b.id },
    });
    await expect(
      prisma.assunto.create({ data: { nome: "Casos especiais", slug: "casos-especiais", disciplinaId, paiId: a.id } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("não apaga assunto usado por uma questão", async () => {
    const assunto = await prisma.assunto.create({ data: { nome: "Crase", slug: `crase-${sufixo}`, disciplinaId } });
    await prisma.questao.create({
      data: {
        tipo: "CERTO_ERRADO",
        enunciado: "Item sobre crase.",
        disciplinaId,
        criadoPorId: autorId,
        assuntos: { create: { assuntoId: assunto.id } },
      },
    });
    await expect(prisma.assunto.delete({ where: { id: assunto.id } })).rejects.toBeTruthy();
  });

  it("não apaga disciplina que tem assuntos", async () => {
    await expect(prisma.disciplina.delete({ where: { id: disciplinaId } })).rejects.toBeTruthy();
  });

  async function novoConcurso(nome: string) {
    return prisma.concurso.create({
      data: { nome, slug: `${nome}-${sufixo}`, disciplinas: { create: [{ disciplinaId, ordem: 0 }] } },
    });
  }

  it("a mesma questão entra em simulados de concursos diferentes", async () => {
    const q = await novaQuestao();
    const pf = await novoConcurso("pf");
    const inss = await novoConcurso("inss");
    await prisma.simulado.create({
      data: { concursoId: pf.id, titulo: "S1", questoes: { create: [{ questaoId: q.id, ordem: 0 }] } },
    });
    await prisma.simulado.create({
      data: { concursoId: inss.id, titulo: "S1", questoes: { create: [{ questaoId: q.id, ordem: 0 }] } },
    });
    expect(await prisma.simuladoQuestao.count({ where: { questaoId: q.id } })).toBe(2);
  });

  it("não repete a questão no mesmo simulado", async () => {
    const q = await novaQuestao();
    const c = await novoConcurso("repete");
    const s = await prisma.simulado.create({ data: { concursoId: c.id, titulo: "S1" } });
    await prisma.simuladoQuestao.create({ data: { simuladoId: s.id, questaoId: q.id, ordem: 0 } });
    await expect(
      prisma.simuladoQuestao.create({ data: { simuladoId: s.id, questaoId: q.id, ordem: 1 } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("não apaga questão que está em simulado, nem concurso que tem simulado", async () => {
    const q = await novaQuestao();
    const c = await novoConcurso("trava");
    const s = await prisma.simulado.create({
      data: { concursoId: c.id, titulo: "S1", questoes: { create: [{ questaoId: q.id, ordem: 0 }] } },
    });
    await expect(prisma.questao.delete({ where: { id: q.id } })).rejects.toMatchObject({ code: "P2003" });
    await expect(prisma.concurso.delete({ where: { id: c.id } })).rejects.toMatchObject({ code: "P2003" });
    // Apagar o simulado solta a questão (só o vínculo some, a questão fica).
    await prisma.simulado.delete({ where: { id: s.id } });
    expect(await prisma.questao.findUnique({ where: { id: q.id } })).not.toBeNull();
  });

  it("só uma tentativa em andamento por aluno e simulado; simulado feito não é apagado", async () => {
    const q = await novaQuestao();
    const c = await novoConcurso("tentativa");
    const s = await prisma.simulado.create({
      data: { concursoId: c.id, titulo: "S1", questoes: { create: [{ questaoId: q.id, ordem: 0 }] } },
    });
    const t = await prisma.tentativa.create({ data: { usuarioId: autorId, simuladoId: s.id } });
    await expect(prisma.tentativa.create({ data: { usuarioId: autorId, simuladoId: s.id } })).rejects.toMatchObject({
      code: "P2002",
    });
    // Finalizada, libera uma nova.
    await prisma.tentativa.update({ where: { id: t.id }, data: { finalizadaEm: new Date() } });
    await prisma.tentativa.create({ data: { usuarioId: autorId, simuladoId: s.id } });
    await expect(prisma.simulado.delete({ where: { id: s.id } })).rejects.toMatchObject({ code: "P2003" });
    await prisma.tentativa.deleteMany({ where: { simuladoId: s.id } });
  });

  it("limite de ações conta por janela, inclusive com chamadas simultâneas", async () => {
    const chave = `teste:${sufixo}`;
    const t0 = 1_000_000 * 60_000;
    const contagens = await Promise.all(Array.from({ length: 10 }, () => registrarAcao(prisma, chave, 60_000, t0)));
    // Dez ao mesmo tempo: cada uma recebe um número diferente, de 1 a 10.
    expect([...contagens].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    // Minuto seguinte: recomeça.
    expect(await registrarAcao(prisma, chave, 60_000, t0 + 60_000)).toBe(1);
    await prisma.limiteAcao.delete({ where: { chave } });
  });

  it("importação: simular não grava, reimportar não duplica, publicar sem comentário vira rascunho", async () => {
    const disc = `Importada ${sufixo}`;
    const { itens, erros } = analisarArquivo({
      ondeCaiu: `Banca ${sufixo} · 2024`,
      questoes: [
        {
          disciplina: disc,
          assunto: "Tema > Subtema",
          enunciado: `Primeira importada ${sufixo}?`,
          alternativas: ["a", "b", "c", "d"],
          correta: "B",
          comentario: "Porque sim.",
        },
        {
          disciplina: disc,
          assunto: "Tema",
          enunciado: `Segunda importada ${sufixo}, certo ou errado.`,
          correta: "Errado",
        },
        {
          disciplina: disc,
          enunciado: `Terceira com origem própria ${sufixo}.`,
          correta: "C",
          ondeCaiu: "Outra prova",
        },
      ],
    });
    expect(erros).toEqual([]);
    const opcoes = { status: "PUBLICADA" as const, criarFaltantes: true, duplicadas: "pular" as const, autorId };

    const previa = await importarQuestoes(prisma, itens, { ...opcoes, simular: true });
    expect([previa.novas, previa.comErro, previa.comoRascunho]).toEqual([3, 0, 2]);
    expect(previa.criados.assuntos).toEqual(["Tema", "Tema › Subtema"]);
    expect(await prisma.disciplina.count({ where: { nome: disc } })).toBe(0);

    const feita = await importarQuestoes(prisma, itens, { ...opcoes, simular: false });
    expect(feita.novas).toBe(3);
    const status = await prisma.questao.findMany({
      where: { disciplina: { nome: disc } },
      orderBy: { numero: "asc" },
      select: { status: true, ondeCaiu: true },
    });
    expect(status.map((q) => q.status)).toEqual(["PUBLICADA", "RASCUNHO", "RASCUNHO"]);
    expect(status.map((q) => q.ondeCaiu)).toEqual([`Banca ${sufixo} · 2024`, `Banca ${sufixo} · 2024`, "Outra prova"]);

    const de_novo = await importarQuestoes(prisma, itens, { ...opcoes, simular: false });
    expect([de_novo.novas, de_novo.puladas]).toEqual([0, 3]);
    expect(await prisma.questao.count({ where: { disciplina: { nome: disc } } })).toBe(3);

    // Limpeza (questões, assuntos e disciplina criadas aqui).
    await prisma.questao.deleteMany({ where: { disciplina: { nome: disc } } });
    await prisma.assunto.deleteMany({ where: { disciplina: { nome: disc }, NOT: { paiId: null } } });
    await prisma.assunto.deleteMany({ where: { disciplina: { nome: disc } } });
    await prisma.disciplina.deleteMany({ where: { nome: disc } });
  });

  it("venda: pedido fotografa o preço, não duplica, confirma uma vez só e soma meses", async () => {
    const curso = await prisma.concurso.create({
      data: {
        nome: `Curso venda ${sufixo}`,
        slug: `curso-venda-${sufixo}`,
        status: "PUBLICADO",
        precoCentavos: 4990,
        acessoMeses: 12,
      },
    });
    const agora = new Date("2026-01-31T12:00:00Z");
    const p1 = await criarPedido(prisma, autorId, curso.id, agora);
    expect(p1).toMatchObject({ ok: true, liberado: false });
    // Pedir de novo devolve o mesmo pedido aberto (índice parcial garante no banco).
    const p2 = await criarPedido(prisma, autorId, curso.id, agora);
    expect(p2.ok && p1.ok && p2.pedidoId === p1.pedidoId).toBe(true);
    // Mudar o preço depois não muda o pedido.
    await prisma.concurso.update({ where: { id: curso.id }, data: { precoCentavos: 9990 } });
    const pedidoId = p1.ok ? p1.pedidoId : "";
    expect((await prisma.pedido.findUniqueOrThrow({ where: { id: pedidoId } })).valorCentavos).toBe(4990);
    expect(await prisma.matricula.count({ where: { usuarioId: autorId, concursoId: curso.id } })).toBe(0);

    // Confirmar duas vezes ao mesmo tempo: libera uma vez.
    const [a, b] = await Promise.all([
      confirmarPedido(prisma, pedidoId, "admin", agora),
      confirmarPedido(prisma, pedidoId, "pagbank", agora),
    ]);
    expect([a, b].sort()).toEqual(["ja-estava", "liberado"]);
    const m1 = await prisma.matricula.findUniqueOrThrow({
      where: { usuarioId_concursoId: { usuarioId: autorId, concursoId: curso.id } },
    });
    expect(m1.expiraEm?.toISOString()).toBe("2027-01-31T12:00:00.000Z");

    // Comprar de novo antes de vencer: soma 12 meses a partir do fim atual.
    const p3 = await criarPedido(prisma, autorId, curso.id, agora);
    await confirmarPedido(prisma, p3.ok ? p3.pedidoId : "", "admin", agora);
    const m2 = await prisma.matricula.findUniqueOrThrow({
      where: { usuarioId_concursoId: { usuarioId: autorId, concursoId: curso.id } },
    });
    expect(m2.expiraEm?.toISOString()).toBe("2028-01-31T12:00:00.000Z");

    // Cancelar só vale para pedido aberto.
    const p4 = await criarPedido(prisma, autorId, curso.id, agora);
    expect(await cancelarPedido(prisma, p4.ok ? p4.pedidoId : "")).toBe(true);
    expect(await cancelarPedido(prisma, p4.ok ? p4.pedidoId : "")).toBe(false);
    // Curso com aluno não é apagado.
    await expect(prisma.concurso.delete({ where: { id: curso.id } })).rejects.toMatchObject({ code: "P2003" });
  });

  it("venda: curso grátis libera na hora; vitalício não se compra de novo; fora do catálogo não vende", async () => {
    const gratis = await prisma.concurso.create({
      data: { nome: `Curso grátis ${sufixo}`, slug: `curso-gratis-${sufixo}`, status: "PUBLICADO", precoCentavos: 0 },
    });
    const r = await criarPedido(prisma, autorId, gratis.id);
    expect(r).toMatchObject({ ok: true, liberado: true });
    const m = await prisma.matricula.findUniqueOrThrow({
      where: { usuarioId_concursoId: { usuarioId: autorId, concursoId: gratis.id } },
    });
    expect(m.expiraEm).toBeNull();
    expect(await criarPedido(prisma, autorId, gratis.id)).toEqual({ ok: false, motivo: "ja-tem-vitalicio" });

    const semPreco = await prisma.concurso.create({
      data: { nome: `Curso sem preço ${sufixo}`, slug: `curso-sem-preco-${sufixo}`, status: "PUBLICADO" },
    });
    expect(await criarPedido(prisma, autorId, semPreco.id)).toEqual({ ok: false, motivo: "curso-indisponivel" });
  });

  it("soma meses respeitando o fim do mês", () => {
    expect(somarMeses(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(somarMeses(new Date("2026-03-15T10:00:00Z"), 12).toISOString()).toBe("2027-03-15T10:00:00.000Z");
  });
});
