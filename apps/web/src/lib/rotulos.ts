import type { ROTULO_ESCOLARIDADE } from "@app/validators";

type ProvaParaRotulo = {
  ano: number;
  cargo: string;
  escolaridade: keyof typeof ROTULO_ESCOLARIDADE;
  banca: { sigla: string };
  orgao: { sigla: string; uf: string | null };
};

/** "FGV · TJ-SP · 2024 · Analista Judiciário" */
export function rotuloProva(p: ProvaParaRotulo): string {
  const orgao = p.orgao.uf ? `${p.orgao.sigla}-${p.orgao.uf}` : p.orgao.sigla;
  return `${p.banca.sigla} · ${orgao} · ${p.ano} · ${p.cargo}`;
}
