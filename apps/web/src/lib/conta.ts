import "server-only";
import { prisma } from "@app/db";
import { cookies } from "next/headers";
import { auth } from "./auth";
import { COOKIE_SEGURO, NOME_COOKIE_SESSAO } from "./cookies-sessao";
import { emailComBotao, enviarEmail } from "./email";

// Peças das ações de conta (senha, e-mail, sessões). Usam o mesmo algoritmo
// de senha do Better Auth (scrypt), pelo contexto dele: nada de um segundo
// formato de hash no banco.

export async function gerarHashSenha(senha: string): Promise<string> {
  return (await auth.$context).password.hash(senha);
}

/** Hash da senha com e-mail e senha da conta, ou null se ela só entra pelo Google. */
export async function hashSenhaDaConta(usuarioId: string): Promise<string | null> {
  const conta = await prisma.account.findFirst({
    where: { userId: usuarioId, providerId: "credential" },
    select: { password: true },
  });
  return conta?.password ?? null;
}

export async function senhaConfere(hash: string, senha: string): Promise<boolean> {
  try {
    return await (await auth.$context).password.verify({ hash, password: senha });
  } catch {
    return false;
  }
}

/** Apaga o cookie da sessão deste navegador (depois de a sessão sair do banco). */
export async function apagarCookieSessao() {
  const jar = await cookies();
  const base = { path: "/", secure: COOKIE_SEGURO, httpOnly: true, sameSite: "lax" as const, maxAge: 0 };
  jar.set(NOME_COOKIE_SESSAO, "", base);
  jar.set("better-auth.dont_remember", "", base);
}

export function urlDoSite(caminho: string): string {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return new URL(caminho, base).toString();
}

/** Aviso ao dono da conta de que algo sensível mudou (sem link para clicar). */
export async function avisarMudanca(para: string, titulo: string, paragrafo: string) {
  const { texto, html } = emailComBotao({
    titulo,
    paragrafo: `${paragrafo} Se não foi você, redefina sua senha agora e fale com o suporte.`,
    botao: "Redefinir senha",
    url: urlDoSite("/esqueci-senha"),
  });
  await enviarEmail({ para, assunto: titulo, texto, html });
}
