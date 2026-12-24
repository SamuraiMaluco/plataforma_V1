// Papéis e o que cada um alcança. Usado pelo proxy (sem "server-only") e pela
// lib/sessao.ts. O papel sempre vem do banco (sessão), nunca de formulário.
//
// Equipe = quem produz conteúdo: o ADMIN (que também é professor) e o PROFESSOR.
// Algumas áreas são só do admin: dinheiro, segurança e a gestão dos professores.

export const ehEquipe = (papel: string | null | undefined) => papel === "ADMIN" || papel === "PROFESSOR";

const SO_ADMIN = ["/admin/financeiro", "/admin/seguranca", "/admin/professores", "/admin/site"];

/** Rota da área admin que o professor não alcança (para ele, 404). */
export const rotaSoDoAdmin = (caminho: string) => SO_ADMIN.some((r) => caminho === r || caminho.startsWith(`${r}/`));

/** O papel pode abrir este caminho dentro de /admin? */
export const podeAbrirAdmin = (papel: string | null | undefined, caminho: string) =>
  papel === "ADMIN" || (papel === "PROFESSOR" && !rotaSoDoAdmin(caminho));
