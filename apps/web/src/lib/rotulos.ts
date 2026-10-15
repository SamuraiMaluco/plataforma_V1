type OrigemParaRotulo = {
  banca: { sigla: string } | null;
  orgao: { sigla: string; uf: string | null } | null;
  ano: number | null;
};

export function rotuloOrgao(o: { sigla: string; uf: string | null }): string {
  return o.uf ? `${o.sigla}-${o.uf}` : o.sigla;
}

/** "FGV · TJ-SP · 2024", ou "Inédita" quando a questão não tem origem. */
export function rotuloOrigem(q: OrigemParaRotulo): string {
  const partes = [q.banca?.sigla, q.orgao ? rotuloOrgao(q.orgao) : null, q.ano].filter(Boolean);
  return partes.length > 0 ? partes.join(" · ") : "Inédita";
}
