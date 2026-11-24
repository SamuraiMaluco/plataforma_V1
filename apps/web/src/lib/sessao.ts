import "server-only";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import { ehEquipe } from "./papeis";
import { VERSAO_TERMOS } from "./termos";

export type UsuarioAtual = { id: string; nome: string; email: string; papel: string; termosEmDia: boolean };

// Uma leitura de sessão por requisição, mesmo que várias partes da tela peçam.
const lerSessao = cache(async () => auth.api.getSession({ headers: await headers() }));

function paraUsuario(sessao: NonNullable<Awaited<ReturnType<typeof lerSessao>>>): UsuarioAtual {
  const { user } = sessao;
  return {
    id: user.id,
    nome: user.name,
    email: user.email,
    papel: String(user.papel ?? "ALUNO"),
    termosEmDia: user.termosVersaoAceita === VERSAO_TERMOS,
  };
}

/**
 * Camada única de acesso à sessão: lê o cookie, confere no banco e devolve só
 * o que as telas precisam. Sem sessão válida, manda para /entrar.
 * Lê a requisição, então quem chama precisa estar dentro de um <Suspense>
 * (ou num segmento com `instant = false`).
 */
export async function exigirUsuario(): Promise<UsuarioAtual> {
  const sessao = await lerSessao();
  if (!sessao) redirect("/entrar");
  const usuario = paraUsuario(sessao);
  // Termos novos (ou conta criada pelo Google): confirma antes de seguir.
  if (!usuario.termosEmDia) redirect("/aceitar-termos");
  return usuario;
}

/** Usuário logado ou null, sem redirecionar. */
export async function usuarioOpcional(): Promise<UsuarioAtual | null> {
  const sessao = await lerSessao();
  return sessao ? paraUsuario(sessao) : null;
}

/** Id (não o token) da sessão deste navegador, para marcar "esta sessão" na lista. */
export async function idDaSessaoAtual(): Promise<string | null> {
  return (await lerSessao())?.session.id ?? null;
}

/**
 * Área administrativa. Quem não é admin (ou nem está logado) recebe 404:
 * um 403 confirmaria que a página existe.
 */
export async function exigirAdmin(): Promise<UsuarioAtual> {
  const usuario = await usuarioOpcional();
  if (usuario?.papel !== "ADMIN") notFound();
  return usuario;
}

/**
 * Versão para Server Actions: elas podem ser chamadas por POST direto, sem
 * passar pela tela, então cada ação confere de novo. Lança erro em vez de 404.
 */
export async function exigirAdminNaAcao(): Promise<UsuarioAtual> {
  const usuario = await usuarioOpcional();
  if (usuario?.papel !== "ADMIN") throw new Error("Acesso negado.");
  return usuario;
}

/**
 * Área de conteúdo do painel (cursos, aulas, simulados, questões, matérias):
 * admin e professor. Os demais recebem 404, como no resto do painel.
 */
export async function exigirEquipe(): Promise<UsuarioAtual> {
  const usuario = await usuarioOpcional();
  if (!ehEquipe(usuario?.papel)) notFound();
  return usuario as UsuarioAtual;
}

/** Versão para Server Actions de conteúdo (admin ou professor). */
export async function exigirEquipeNaAcao(): Promise<UsuarioAtual> {
  const usuario = await usuarioOpcional();
  if (!ehEquipe(usuario?.papel)) throw new Error("Acesso negado.");
  return usuario as UsuarioAtual;
}

/** Versão para Server Actions da área do aluno: sem sessão, lança erro (a tela mostra a mensagem). */
export async function exigirUsuarioNaAcao(): Promise<UsuarioAtual> {
  const usuario = await usuarioOpcional();
  if (!usuario) throw new Error("Sessão expirada.");
  return usuario;
}
