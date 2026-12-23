import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { concederCurso, confirmarPedido, criarPedido, estornarPedido, prisma } from "./index";

// Ciclo 2 (§20 e §21): o estorno tira só o que o pedido estornado deu, e
// operações simultâneas no mesmo aluno/curso não perdem nem duplicam acesso.
// Contra o banco de TESTE (DATABASE_URL_TESTE); cada execução usa um sufixo e apaga o que criou.

const s = randomUUID().slice(0, 8);
const usuarios: string[] = [];
let curso6 = ""; // R$ 100, 6 meses
let cursoVitalicio = ""; // R$ 300, vitalício

async function novoAluno(nome: string) {
  const id = `venda-${nome}-${s}`;
  await prisma.user.create({ data: { id, name: nome, email: `${id}@teste.local` } });
  usuarios.push(id);
  return id;
}
const chave = (usuarioId: string, concursoId: string) => ({ usuarioId_concursoId: { usuarioId, concursoId } });
const iso = (d: Date | null | undefined) => (d === null ? null : d?.toISOString());

describe.skipIf(!process.env.DATABASE_URL)("origem do acesso e concorrência", () => {
  beforeAll(async () => {
    const base = { status: "PUBLICADO" as const };
    curso6 = (
      await prisma.concurso.create({
        data: { ...base, nome: `Curso 6m ${s}`, slug: `venda-6m-${s}`, precoCentavos: 10_000, acessoMeses: 6 },
      })
    ).id;
    cursoVitalicio = (
      await prisma.concurso.create({
        data: { ...base, nome: `Curso vit ${s}`, slug: `venda-vit-${s}`, precoCentavos: 30_000, acessoMeses: null },
      })
    ).id;
  });
  afterAll(async () => {
    await prisma.matricula.deleteMany({ where: { usuarioId: { in: usuarios } } });
    await prisma.pedido.deleteMany({ where: { usuarioId: { in: usuarios } } });
    await prisma.concurso.deleteMany({ where: { id: { in: [curso6, cursoVitalicio] } } });
    await prisma.user.deleteMany({ where: { id: { in: usuarios } } });
  });

  it("matrícula antiga (sem pedido) sobrevive ao estorno da compra feita por cima", async () => {
    const aluno = await novoAluno("antigo");
    // Matrícula de antes das vendas: até 01/05/2026, registrada como base (como faz a migração).
    await prisma.matricula.create({
      data: {
        usuarioId: aluno,
        concursoId: curso6,
        inicioEm: new Date("2025-11-01T00:00:00Z"),
        expiraEm: new Date("2026-05-01T00:00:00Z"),
        baseOrigem: "legado",
        baseInicioEm: new Date("2025-11-01T00:00:00Z"),
        baseExpiraEm: new Date("2026-05-01T00:00:00Z"),
      },
    });
    // Renova em março: os 6 meses somam a partir do fim atual (maio -> novembro).
    const t = new Date("2026-03-01T12:00:00Z");
    const p = await criarPedido(prisma, aluno, curso6, t);
    expect(p.ok).toBe(true);
    await confirmarPedido(prisma, p.ok ? p.pedidoId : "", "mercadopago:1", t, `venda-a-${s}`);
    expect(iso((await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) })).expiraEm)).toBe(
      "2026-11-01T00:00:00.000Z",
    );
    // Estorno: volta EXATAMENTE à matrícula antiga (antes, a matrícula era apagada).
    expect(await estornarPedido(prisma, p.ok ? p.pedidoId : "")).toBe("estornado");
    const m = await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) });
    expect(iso(m.expiraEm)).toBe("2026-05-01T00:00:00.000Z");
    expect(iso(m.inicioEm)).toBe("2025-11-01T00:00:00.000Z");
  });

  it("matrícula antiga vencida continua registrada (vencida) depois do estorno da renovação", async () => {
    const aluno = await novoAluno("vencido");
    await prisma.matricula.create({
      data: {
        usuarioId: aluno,
        concursoId: curso6,
        inicioEm: new Date("2025-01-01T00:00:00Z"),
        expiraEm: new Date("2025-07-01T00:00:00Z"),
        baseOrigem: "legado",
        baseInicioEm: new Date("2025-01-01T00:00:00Z"),
        baseExpiraEm: new Date("2025-07-01T00:00:00Z"),
      },
    });
    const t = new Date("2026-02-01T12:00:00Z");
    const p = await criarPedido(prisma, aluno, curso6, t);
    await confirmarPedido(prisma, p.ok ? p.pedidoId : "", "mercadopago:2", t, `venda-b-${s}`);
    expect(await estornarPedido(prisma, p.ok ? p.pedidoId : "")).toBe("estornado");
    const m = await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) });
    expect(iso(m.expiraEm)).toBe("2025-07-01T00:00:00.000Z");
  });

  it("vitalícia antiga não é afetada pelo estorno de outra compra do aluno", async () => {
    const aluno = await novoAluno("vitalicio");
    await prisma.matricula.create({
      data: {
        usuarioId: aluno,
        concursoId: cursoVitalicio,
        expiraEm: null,
        baseOrigem: "legado",
        baseInicioEm: new Date("2025-01-01T00:00:00Z"),
        baseExpiraEm: null,
      },
    });
    // Já tem vitalício: não há o que comprar de novo nesse curso.
    expect(await criarPedido(prisma, aluno, cursoVitalicio)).toEqual({ ok: false, motivo: "ja-tem-vitalicio" });
    // Compra e estorno em OUTRO curso não mexem no vitalício.
    const p = await criarPedido(prisma, aluno, curso6);
    await confirmarPedido(prisma, p.ok ? p.pedidoId : "", "mercadopago:3", new Date(), `venda-c-${s}`);
    await estornarPedido(prisma, p.ok ? p.pedidoId : "");
    expect((await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, cursoVitalicio) })).expiraEm).toBeNull();
    expect(await prisma.matricula.findUnique({ where: chave(aluno, curso6) })).toBeNull();
  });

  it("estorno de compra preserva a cortesia dada pelo admin", async () => {
    const aluno = await novoAluno("cortesia");
    const t0 = new Date("2026-01-10T12:00:00Z");
    expect(await concederCurso(prisma, aluno, curso6, "admin-x", t0)).toBe("concedido");
    const t1 = new Date("2026-02-10T12:00:00Z");
    const p = await criarPedido(prisma, aluno, curso6, t1);
    await confirmarPedido(prisma, p.ok ? p.pedidoId : "", "mercadopago:4", t1, `venda-d-${s}`);
    // 6 (cortesia) + 6 (compra) a partir de janeiro.
    expect(iso((await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) })).expiraEm)).toBe(
      "2027-01-10T12:00:00.000Z",
    );
    await estornarPedido(prisma, p.ok ? p.pedidoId : "");
    // Fica a cortesia (6 meses a partir de janeiro).
    expect(iso((await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) })).expiraEm)).toBe(
      "2026-07-10T12:00:00.000Z",
    );
  });

  it("dois cliques juntos em 'comprar' criam UM pedido, sem erro", async () => {
    const aluno = await novoAluno("clique");
    const [a, b] = await Promise.all([criarPedido(prisma, aluno, curso6), criarPedido(prisma, aluno, curso6)]);
    expect(a.ok && b.ok).toBe(true);
    expect(a.ok && b.ok && a.pedidoId === b.pedidoId).toBe(true);
    expect(await prisma.pedido.count({ where: { usuarioId: aluno, concursoId: curso6 } })).toBe(1);
  });

  it("pagamento e cortesia ao mesmo tempo: os dois períodos somam (nenhum se perde)", async () => {
    const aluno = await novoAluno("simultaneo");
    const t = new Date("2026-04-01T12:00:00Z");
    const p = await criarPedido(prisma, aluno, curso6, t);
    await Promise.all([
      confirmarPedido(prisma, p.ok ? p.pedidoId : "", "mercadopago:5", t, `venda-e-${s}`),
      concederCurso(prisma, aluno, curso6, "admin-y", t),
    ]);
    const m = await prisma.matricula.findUniqueOrThrow({ where: chave(aluno, curso6) });
    // A cortesia cancela o pedido aberto se chegar primeiro; se o pagamento chegar primeiro,
    // somam 12 meses. Nos dois casos, o resultado bate com os pedidos pagos.
    const pagos = await prisma.pedido.count({ where: { usuarioId: aluno, concursoId: curso6, status: "PAGO" } });
    expect(iso(m.expiraEm)).toBe(pagos === 2 ? "2027-04-01T12:00:00.000Z" : "2026-10-01T12:00:00.000Z");
  });

  it("dois estornos ao mesmo tempo deixam a matrícula coerente", async () => {
    const aluno = await novoAluno("estornos");
    const t0 = new Date("2026-01-01T12:00:00Z");
    const p1 = await criarPedido(prisma, aluno, curso6, t0);
    await confirmarPedido(prisma, p1.ok ? p1.pedidoId : "", "mercadopago:6", t0, `venda-f-${s}`);
    const t1 = new Date("2026-02-01T12:00:00Z");
    const p2 = await criarPedido(prisma, aluno, curso6, t1);
    await confirmarPedido(prisma, p2.ok ? p2.pedidoId : "", "mercadopago:7", t1, `venda-g-${s}`);
    const r = await Promise.all([
      estornarPedido(prisma, p1.ok ? p1.pedidoId : ""),
      estornarPedido(prisma, p2.ok ? p2.pedidoId : ""),
      estornarPedido(prisma, p2.ok ? p2.pedidoId : ""),
    ]);
    expect(r.filter((x) => x === "estornado")).toHaveLength(2);
    expect(await prisma.matricula.findUnique({ where: chave(aluno, curso6) })).toBeNull();
  });
});
