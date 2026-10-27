/** O texto "onde caiu" da questão, ou "Inédita" quando não há. */
export function rotuloOrigem(q: { ondeCaiu: string | null }): string {
  return q.ondeCaiu?.trim() || "Inédita";
}
