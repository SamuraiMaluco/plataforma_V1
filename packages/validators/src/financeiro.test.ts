import { describe, expect, it } from "vitest";
import {
  despesaSchema,
  despesasPorMes,
  inicioDoMes,
  mesEmSaoPaulo,
  mesesEntre,
  resumoFinanceiroPorMes,
  rotuloMes,
  somarMes,
  ticketMedio,
  totalDoPeriodo,
} from "./index";

describe("financeiro", () => {
  it("mês no horário de Brasília", () => {
    // 01/11 às 01:00 UTC ainda é 31/10 em Brasília.
    expect(mesEmSaoPaulo(new Date("2026-11-01T01:00:00Z"))).toBe("2026-10");
    expect(mesEmSaoPaulo(new Date("2026-11-01T03:00:00Z"))).toBe("2026-11");
    expect(inicioDoMes("2026-11").toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(somarMes("2026-11", 2)).toBe("2027-01");
    expect(somarMes("2026-01", -1)).toBe("2025-12");
    expect(mesesEntre("2026-11", "2027-02")).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(rotuloMes("2026-11")).toBe("nov/26");
  });

  it("despesa avulsa pesa no mês dela; mensal, em todo mês até o fim", () => {
    const meses = mesesEntre("2026-09", "2026-12");
    const r = despesasPorMes(
      [
        { valorCentavos: 1000, data: "2026-10-15", mensal: false, ate: null },
        { valorCentavos: 5000, data: "2026-10-01", mensal: true, ate: null },
        { valorCentavos: 300, data: "2026-09-10", mensal: true, ate: "2026-10-31" },
      ],
      meses,
    );
    expect([...r.entries()]).toEqual([
      ["2026-09", 300],
      ["2026-10", 6300],
      ["2026-11", 5000],
      ["2026-12", 5000],
    ]);
    const linhas = resumoFinanceiroPorMes(new Map([["2026-10", { bruta: 20000, taxas: 0 }]]), new Map(), r, meses);
    expect(linhas[1]).toEqual({
      mes: "2026-10",
      bruta: 20000,
      taxas: 0,
      reembolsos: 0,
      liquida: 20000,
      despesas: 6300,
      resultado: 13700,
    });
    expect(linhas[2]?.resultado).toBe(-5000);
  });

  it("separa bruta, taxas, reembolsos, líquida, despesas e resultado (bruto não é lucro)", () => {
    const meses = ["2026-11", "2026-12"];
    const linhas = resumoFinanceiroPorMes(
      // Novembro: R$ 300 vendidos, R$ 14,97 de taxa informada.
      new Map([["2026-11", { bruta: 30000, taxas: 1497 }]]),
      // Dezembro: uma venda de novembro (R$ 100) foi estornada.
      new Map([["2026-12", 10000]]),
      new Map([
        ["2026-11", 5000],
        ["2026-12", 5000],
      ]),
      meses,
    );
    expect(linhas[0]).toEqual({
      mes: "2026-11",
      bruta: 30000,
      taxas: 1497,
      reembolsos: 0,
      liquida: 28503,
      despesas: 5000,
      resultado: 23503,
    });
    expect(linhas[1]).toEqual({
      mes: "2026-12",
      bruta: 0,
      taxas: 0,
      reembolsos: 10000,
      liquida: -10000,
      despesas: 5000,
      resultado: -15000,
    });
    expect(totalDoPeriodo(linhas)).toEqual({
      bruta: 30000,
      taxas: 1497,
      reembolsos: 10000,
      liquida: 18503,
      despesas: 10000,
      resultado: 8503,
    });
    expect(ticketMedio(30000, 3)).toBe(10000);
    expect(ticketMedio(0, 0)).toBeNull();
  });

  it("valida a despesa", () => {
    const ok = despesaSchema.safeParse({
      descricao: "Railway",
      categoria: "",
      valor: "25,00",
      data: "2026-11-03",
      mensal: "on",
    });
    expect(ok.success && ok.data.valor === 2500 && ok.data.mensal && ok.data.categoria === "Outros").toBe(true);
    expect(despesaSchema.safeParse({ descricao: "X", valor: "0", data: "2026-11-03" }).success).toBe(false);
    const fim = despesaSchema.safeParse({ descricao: "Curso", valor: "10", data: "2026-11-03", ate: "2026-12-01" });
    expect(fim.success).toBe(false);
    const antes = despesaSchema.safeParse({
      descricao: "Curso",
      valor: "10",
      data: "2026-11-03",
      mensal: "on",
      ate: "2026-10-01",
    });
    expect(antes.success).toBe(false);
  });
});
