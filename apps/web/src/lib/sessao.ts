import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";

export type UsuarioAtual = { id: string; nome: string; email: string; papel: string };

/**
 * Camada única de acesso à sessão: lê o cookie, confere no banco e devolve só
 * o que as telas precisam. Sem sessão válida, manda para /entrar.
 * Lê a requisição, então quem chama precisa estar dentro de um <Suspense>.
 */
export async function exigirUsuario(): Promise<UsuarioAtual> {
  const sessao = await auth.api.getSession({ headers: await headers() });
  if (!sessao) redirect("/entrar");
  const { user } = sessao;
  return { id: user.id, nome: user.name, email: user.email, papel: String(user.papel ?? "ALUNO") };
}
