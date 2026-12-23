// Regras puras do pagamento on-line (sem rede, sem banco), testadas aqui.

/**
 * O aluno só é mandado para um checkout do Mercado Pago de verdade: https e
 * domínio do Mercado Pago (ou Mercado Livre, que o Mercado Pago usa). Nos
 * testes, `origemSimulada` libera a origem do Mercado Pago simulado.
 */
export function linkCheckoutConfiavel(url: string, origemSimulada?: string | null): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.username || u.password) return false;
  const doMercadoPago =
    /(^|\.)mercadopago\.com(\.br)?$/.test(u.hostname) || /(^|\.)mercadolibre\.com$/.test(u.hostname);
  if (u.protocol === "https:" && doMercadoPago) return true;
  return Boolean(origemSimulada) && u.origin === origemSimulada;
}

/** Conta (user_id) dona de um token do Mercado Pago: o número no fim ("APP_USR-...-123456"). */
export function contaDoTokenMercadoPago(token: string): string | null {
  return /-(\d{3,24})$/.exec(token)?.[1] ?? null;
}

export type NumerosDoPagamento = {
  /** Soma das tarifas pagas pelo vendedor (fee_details com fee_payer "collector"); null = não informada. */
  taxaCentavos: number | null;
  /** transaction_details.net_received_amount; null = não informado. */
  liquidoCentavos: number | null;
  aprovadoEm: Date | null;
  liberacaoEm: Date | null;
};

const centavos = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) : null);
const data = (v: unknown) => {
  if (typeof v !== "string") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/**
 * Números REAIS de um pagamento consultado na API do Mercado Pago, sem estimar
 * nada: o que não veio fica null (a tela mostra "não informado").
 */
export function numerosDoPagamento(bruto: {
  fee_details?: unknown;
  transaction_details?: unknown;
  date_approved?: unknown;
  money_release_date?: unknown;
}): NumerosDoPagamento {
  let taxaCentavos: number | null = null;
  if (Array.isArray(bruto.fee_details)) {
    taxaCentavos = 0;
    for (const f of bruto.fee_details) {
      const item = f as { amount?: unknown; fee_payer?: unknown };
      // Só o que sai do vendedor: a tarifa paga pelo comprador não reduz a receita.
      if (item?.fee_payer !== undefined && item.fee_payer !== "collector") continue;
      const c = centavos(item?.amount);
      if (c === null) {
        taxaCentavos = null;
        break;
      }
      taxaCentavos += c;
    }
  }
  const detalhes = (bruto.transaction_details ?? {}) as { net_received_amount?: unknown };
  return {
    taxaCentavos,
    liquidoCentavos: centavos(detalhes.net_received_amount),
    aprovadoEm: data(bruto.date_approved),
    liberacaoEm: data(bruto.money_release_date),
  };
}
