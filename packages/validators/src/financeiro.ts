import { z } from "zod";
import { lerPreco, PRECO_MAXIMO_CENTAVOS } from "./conteudo";

// Financeiro do admin. Receita = pedidos pagos (pela data do pagamento);
// despesas = lançadas pelo admin (avulsas ou mensais). Renda líquida = receita
// menos despesas. Mês sempre no horário de Brasília, como "2026-11".

export const FUSO = "America/Sao_Paulo";
export const CATEGORIAS_DESPESA = [
  "Hospedagem e sistemas",
  "Taxas de pagamento",
  "Marketing",
  "Professores e conteúdo",
  "Impostos",
  "Outros",
];

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-11" do instante dado, no horário de Brasília. */
export function mesEmSaoPaulo(instante: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit" }).formatToParts(
    instante,
  );
  return `${p.find((x) => x.type === "year")?.value}-${p.find((x) => x.type === "month")?.value}`;
}

/** "2026-11-07" do instante dado, no horário de Brasília. */
export function diaEmSaoPaulo(instante: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(instante);
}

/** "2026-11" -> "2026-12" (n pode ser negativo). */
export function somarMes(mes: string, n: number): string {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** Meses de `inicio` a `fim`, inclusive. */
export function mesesEntre(inicio: string, fim: string): string[] {
  const meses: string[] = [];
  for (let m = inicio; m <= fim && meses.length < 240; m = somarMes(m, 1)) meses.push(m);
  return meses;
}

/**
 * Primeiro instante do mês em Brasília, em UTC. Brasília não tem horário de
 * verão desde 2019: o deslocamento é sempre -03:00.
 */
export function inicioDoMes(mes: string): Date {
  return new Date(`${mes}-01T00:00:00-03:00`);
}

const NOME_MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
/** "2026-11" -> "nov/26". */
export function rotuloMes(mes: string): string {
  const [a, m] = mes.split("-");
  return `${NOME_MES[Number(m) - 1]}/${a?.slice(2)}`;
}

export type DespesaParaCalculo = { valorCentavos: number; data: string; mensal: boolean; ate: string | null };

/** Quanto as despesas pesam em cada mês da lista (avulsa no mês dela; mensal todo mês do início ao fim). */
export function despesasPorMes(despesas: DespesaParaCalculo[], meses: string[]): Map<string, number> {
  const total = new Map(meses.map((m) => [m, 0]));
  for (const d of despesas) {
    const inicio = d.data.slice(0, 7);
    const fim = d.mensal ? (d.ate ? d.ate.slice(0, 7) : "9999-12") : inicio;
    for (const m of meses) {
      if (m >= inicio && m <= fim) total.set(m, (total.get(m) ?? 0) + d.valorCentavos);
    }
  }
  return total;
}

/**
 * Uma linha do Financeiro (valores em centavos). Definições (Ciclo 4, §31):
 * - bruta: vendas pagas pelo aluno no mês da APROVAÇÃO, inclusive as que depois
 *   foram estornadas (a venda aconteceu; a devolução sai em `reembolsos`);
 * - taxas: tarifas do Mercado Pago INFORMADAS por ele nas vendas que seguem pagas
 *   (nunca estimadas: venda sem taxa informada conta como zero e é contada à parte);
 * - reembolsos: estornos e contestações, no mês em que o dinheiro voltou;
 * - liquida: bruta − taxas − reembolsos (o que fica das vendas);
 * - despesas: lançadas pelo admin;
 * - resultado: liquida − despesas (resultado operacional; não é lucro contábil).
 */
export type LinhaMes = {
  mes: string;
  bruta: number;
  taxas: number;
  reembolsos: number;
  liquida: number;
  despesas: number;
  resultado: number;
};

export type VendasDoMes = { bruta: number; taxas: number };

export function resumoFinanceiroPorMes(
  vendas: Map<string, VendasDoMes>,
  reembolsos: Map<string, number>,
  despesas: Map<string, number>,
  meses: string[],
): LinhaMes[] {
  return meses.map((mes) => {
    const v = vendas.get(mes) ?? { bruta: 0, taxas: 0 };
    const devolvido = reembolsos.get(mes) ?? 0;
    const liquida = v.bruta - v.taxas - devolvido;
    const gasto = despesas.get(mes) ?? 0;
    return {
      mes,
      bruta: v.bruta,
      taxas: v.taxas,
      reembolsos: devolvido,
      liquida,
      despesas: gasto,
      resultado: liquida - gasto,
    };
  });
}

/** Soma das linhas (o total do período). */
export function totalDoPeriodo(linhas: LinhaMes[]): Omit<LinhaMes, "mes"> {
  const t = { bruta: 0, taxas: 0, reembolsos: 0, liquida: 0, despesas: 0, resultado: 0 };
  for (const l of linhas) {
    t.bruta += l.bruta;
    t.taxas += l.taxas;
    t.reembolsos += l.reembolsos;
    t.liquida += l.liquida;
    t.despesas += l.despesas;
    t.resultado += l.resultado;
  }
  return t;
}

/** Ticket médio: faturamento bruto ÷ quantidade de vendas (null sem vendas). */
export function ticketMedio(bruta: number, vendas: number): number | null {
  return vendas > 0 ? Math.round(bruta / vendas) : null;
}

// --- Formulário de despesa ---------------------------------------------------

export const despesaSchema = z
  .object({
    descricao: z
      .string({ error: "Descreva a despesa." })
      .trim()
      .min(2, "Descreva a despesa.")
      .max(120, "No máximo 120 caracteres."),
    categoria: z
      .string()
      .trim()
      .max(40, "No máximo 40 caracteres.")
      .optional()
      .transform((v) => v || "Outros"),
    valor: z.string({ error: "Informe o valor." }).transform((v, ctx) => {
      const c = lerPreco(v);
      if (c === undefined || c === null || c <= 0) {
        ctx.addIssue({ code: "custom", message: "Valor inválido. Use o formato 49,90." });
        return z.NEVER;
      }
      if (c > PRECO_MAXIMO_CENTAVOS) {
        ctx.addIssue({ code: "custom", message: "Valor acima do máximo." });
        return z.NEVER;
      }
      return c;
    }),
    data: z.string({ error: "Informe a data." }).regex(DATA, "Informe a data."),
    // Checkbox: "on" quando marcado, ausente quando não.
    mensal: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
    ate: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(DATA, "Data inválida.").optional()),
  })
  .refine((d) => !d.ate || d.mensal, { path: ["ate"], message: "Só despesa mensal tem data de fim." })
  .refine((d) => !d.ate || d.ate >= d.data, { path: ["ate"], message: "O fim vem depois do início." });
