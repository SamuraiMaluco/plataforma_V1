import { createHmac, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  assinaturaMercadoPagoValida,
  concluirNotificacao,
  confirmarPedido,
  criarPedido,
  decidirPagamento,
  estornarPedido,
  prisma,
  registrarNotificacao,
} from "./index";

const segredo = "segredo-de-teste";
const assinar = (manifesto: string) => createHmac("sha256", segredo).update(manifesto).digest("hex");

describe("assinatura da notificação do Mercado Pago", () => {
  const ts = "1742505638683";
  const v1 = assinar(`id:123456;request-id:abc-1;ts:${ts};`);

  it("aceita a assinatura certa", () => {
    expect(
      assinaturaMercadoPagoValida({ assinatura: `ts=${ts},v1=${v1}`, requestId: "abc-1", dataId: "123456", segredo }),
    ).toBe(true);
    // Espaços e ordem dos campos não importam.
    expect(
      assinaturaMercadoPagoValida({
        assinatura: ` v1=${v1} , ts=${ts}`,
        requestId: "abc-1",
        dataId: "123456",
        segredo,
      }),
    ).toBe(true);
  });

  it("recusa id, request-id, ts, segredo ou assinatura trocados", () => {
    const base = { assinatura: `ts=${ts},v1=${v1}`, requestId: "abc-1", dataId: "123456", segredo };
    expect(assinaturaMercadoPagoValida({ ...base, dataId: "999" })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, requestId: "outro" })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, assinatura: `ts=1,v1=${v1}` })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, segredo: "outro" })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, assinatura: null })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, assinatura: "lixo" })).toBe(false);
    expect(assinaturaMercadoPagoValida({ ...base, segredo: "" })).toBe(false);
  });

  it("sem request-id, essa parte sai do texto assinado", () => {
    const sem = assinar(`id:123456;ts:${ts};`);
    expect(
      assinaturaMercadoPagoValida({ assinatura: `ts=${ts},v1=${sem}`, requestId: null, dataId: "123456", segredo }),
    ).toBe(true);
  });
});

describe("o que um pagamento significa para o pedido", () => {
  const pedido = { id: "p1", valorCentavos: 29_990 };
  const pagamento = {
    id: "1",
    status: "approved",
    external_reference: "p1",
    transaction_amount: 299.9,
    currency_id: "BRL",
  };

  it("aprovado, em reais, do pedido e com o valor exato: confirma", () => {
    expect(decidirPagamento(pagamento, pedido)).toEqual({ acao: "confirmar" });
  });
  it("valor diferente, outra moeda, outro pedido ou não aprovado: ignora", () => {
    expect(decidirPagamento({ ...pagamento, transaction_amount: 1 }, pedido)).toEqual({
      acao: "ignorar",
      motivo: "valor",
    });
    expect(decidirPagamento({ ...pagamento, currency_id: "USD" }, pedido)).toEqual({
      acao: "ignorar",
      motivo: "moeda",
    });
    expect(decidirPagamento({ ...pagamento, external_reference: "p2" }, pedido)).toEqual({
      acao: "ignorar",
      motivo: "referencia",
    });
    expect(decidirPagamento({ ...pagamento, status: "pending" }, pedido)).toEqual({
      acao: "ignorar",
      motivo: "status:pending",
    });
  });
  it("devolvido ou contestado: estorna", () => {
    expect(decidirPagamento({ ...pagamento, status: "refunded" }, pedido)).toEqual({ acao: "estornar" });
    expect(decidirPagamento({ ...pagamento, status: "charged_back" }, pedido)).toEqual({ acao: "estornar" });
  });
});

describe.skipIf(!process.env.DATABASE_URL)("estorno e notificações no banco", () => {
  const s = randomUUID().slice(0, 8);
  const usuarioId = `pag-${s}`;
  let cursoId = "";

  beforeAll(async () => {
    await prisma.user.create({ data: { id: usuarioId, name: "Pagante", email: `pag-${s}@teste.local` } });
    const curso = await prisma.concurso.create({
      data: {
        nome: `Curso Pag ${s}`,
        slug: `curso-pag-${s}`,
        status: "PUBLICADO",
        precoCentavos: 10_000,
        acessoMeses: 6,
      },
    });
    cursoId = curso.id;
  });
  afterAll(async () => {
    await prisma.matricula.deleteMany({ where: { usuarioId } });
    await prisma.pedido.deleteMany({ where: { usuarioId } });
    await prisma.concurso.deleteMany({ where: { id: cursoId } });
    await prisma.user.deleteMany({ where: { id: usuarioId } });
    await prisma.eventoPagamento.deleteMany({ where: { eventoId: { startsWith: `n-${s}` } } });
  });

  it("estorno tira só o acesso daquele pedido; estornado não volta a valer", async () => {
    const t0 = new Date("2026-01-10T12:00:00Z");
    const p1 = await criarPedido(prisma, usuarioId, cursoId, t0);
    await confirmarPedido(prisma, p1.ok ? p1.pedidoId : "", "mercadopago:1", t0, `mp1-${s}`);
    const t1 = new Date("2026-03-10T12:00:00Z");
    const p2 = await criarPedido(prisma, usuarioId, cursoId, t1);
    await confirmarPedido(prisma, p2.ok ? p2.pedidoId : "", "mercadopago:2", t1, `mp2-${s}`);
    const chave = { usuarioId_concursoId: { usuarioId, concursoId: cursoId } };
    // 6 + 6 meses a partir de janeiro.
    expect((await prisma.matricula.findUniqueOrThrow({ where: chave })).expiraEm?.toISOString()).toBe(
      "2027-01-10T12:00:00.000Z",
    );

    // Estorna a renovação: volta aos 6 meses da primeira compra.
    expect(await estornarPedido(prisma, p2.ok ? p2.pedidoId : "")).toBe("estornado");
    expect(await estornarPedido(prisma, p2.ok ? p2.pedidoId : "")).toBe("ja-estava");
    expect((await prisma.matricula.findUniqueOrThrow({ where: chave })).expiraEm?.toISOString()).toBe(
      "2026-07-10T12:00:00.000Z",
    );
    // Uma notificação atrasada de "aprovado" não ressuscita o pedido estornado.
    expect(await confirmarPedido(prisma, p2.ok ? p2.pedidoId : "", "mercadopago:2")).toBe("estornado");

    // Estorna a primeira também: o acesso some.
    expect(await estornarPedido(prisma, p1.ok ? p1.pedidoId : "")).toBe("estornado");
    expect(await prisma.matricula.findUnique({ where: chave })).toBeNull();
    // Pedido que nem foi pago não estorna.
    const p3 = await criarPedido(prisma, usuarioId, cursoId);
    expect(await estornarPedido(prisma, p3.ok ? p3.pedidoId : "")).toBe("nao-pago");
  });

  it("notificação repetida depois de processada não roda de novo", async () => {
    const dados = { provedor: "mercadopago", eventoId: `n-${s}-1`, tipo: "payment", recursoId: "123" };
    expect(await registrarNotificacao(prisma, dados)).toBe("nova");
    // Falhou no meio (sem concluir): a repetição processa de novo.
    expect(await registrarNotificacao(prisma, dados)).toBe("nova");
    await concluirNotificacao(prisma, "mercadopago", dados.eventoId, "confirmado");
    expect(await registrarNotificacao(prisma, dados)).toBe("repetida");
  });
});
