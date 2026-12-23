import { describe, expect, it } from "vitest";
import { contaDoTokenMercadoPago, linkCheckoutConfiavel, numerosDoPagamento } from "./pagamento";

describe("link do checkout", () => {
  it("aceita só https no domínio do Mercado Pago", () => {
    expect(linkCheckoutConfiavel("https://www.mercadopago.com.br/checkout/v1/redirect?pref_id=1")).toBe(true);
    expect(linkCheckoutConfiavel("https://sandbox.mercadopago.com.br/checkout/v1/redirect?pref_id=1")).toBe(true);
    expect(linkCheckoutConfiavel("https://www.mercadolibre.com/x")).toBe(true);
    expect(linkCheckoutConfiavel("http://www.mercadopago.com.br/checkout")).toBe(false);
    expect(linkCheckoutConfiavel("https://mercadopago.com.br.golpe.com/checkout")).toBe(false);
    expect(linkCheckoutConfiavel("https://golpemercadopago.com.br/checkout")).toBe(false);
    expect(linkCheckoutConfiavel("https://user:senha@www.mercadopago.com.br/")).toBe(false);
    expect(linkCheckoutConfiavel("javascript:alert(1)")).toBe(false);
    expect(linkCheckoutConfiavel("não é url")).toBe(false);
  });
  it("o simulado dos testes só vale com a origem dele declarada", () => {
    expect(linkCheckoutConfiavel("http://localhost:4010/checkout?pref=1")).toBe(false);
    expect(linkCheckoutConfiavel("http://localhost:4010/checkout?pref=1", "http://localhost:4010")).toBe(true);
    expect(linkCheckoutConfiavel("http://localhost:9999/checkout", "http://localhost:4010")).toBe(false);
  });
});

describe("conta do token", () => {
  it("é o número no fim do token", () => {
    expect(contaDoTokenMercadoPago("APP_USR-1234567890-120522-abcdef-987654321")).toBe("987654321");
    expect(contaDoTokenMercadoPago("TEST-1234-120522-abc-123456")).toBe("123456");
    expect(contaDoTokenMercadoPago("TEST-sem-numero")).toBeNull();
    expect(contaDoTokenMercadoPago("")).toBeNull();
  });
});

describe("números reais do pagamento", () => {
  it("soma só as tarifas do vendedor e lê o líquido e as datas", () => {
    expect(
      numerosDoPagamento({
        fee_details: [
          { type: "mercadopago_fee", amount: 5.99, fee_payer: "collector" },
          { type: "financing_fee", amount: 3.1, fee_payer: "payer" },
          { type: "application_fee", amount: 0.5, fee_payer: "collector" },
        ],
        transaction_details: { net_received_amount: 123.41 },
        date_approved: "2026-12-01T10:00:00.000-03:00",
        money_release_date: "2026-12-31T10:00:00.000-03:00",
      }),
    ).toEqual({
      taxaCentavos: 649,
      liquidoCentavos: 12341,
      aprovadoEm: new Date("2026-12-01T13:00:00.000Z"),
      liberacaoEm: new Date("2026-12-31T13:00:00.000Z"),
    });
  });
  it("o que não veio fica vazio (nunca estimado)", () => {
    expect(numerosDoPagamento({})).toEqual({
      taxaCentavos: null,
      liquidoCentavos: null,
      aprovadoEm: null,
      liberacaoEm: null,
    });
    expect(numerosDoPagamento({ fee_details: [] }).taxaCentavos).toBe(0);
    expect(numerosDoPagamento({ fee_details: [{ amount: "x", fee_payer: "collector" }] }).taxaCentavos).toBeNull();
    expect(numerosDoPagamento({ date_approved: "ontem" }).aprovadoEm).toBeNull();
  });
});
