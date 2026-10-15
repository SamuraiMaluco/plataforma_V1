/** Início do dia de hoje no horário de Brasília (sem horário de verão desde 2019). */
export function inicioDoDiaEmSaoPaulo(agora = new Date()): Date {
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(agora);
  return new Date(`${dia}T00:00:00-03:00`);
}
