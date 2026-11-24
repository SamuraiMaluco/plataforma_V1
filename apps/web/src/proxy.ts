import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { NOME_COOKIE_SESSAO } from "@/lib/cookies-sessao";
import { podeAbrirAdmin } from "@/lib/papeis";

// Roda antes de qualquer renderização.
//
// Área do aluno (/painel, /cursos, /questoes, /simulados, /anotacoes, /desempenho, /conta): redirecionamento rápido para quem nem tem cookie. Não é a checagem
// de segurança (essa é a lib/sessao.ts). Não mandamos quem TEM cookie para fora
// de /entrar: cookie inválido criaria laço /painel <-> /entrar.
//
// /admin: aqui a checagem é completa (sessão no banco + papel), porque só assim
// a resposta sai com status 404 de verdade. Em produção o Next envia o começo
// da página antes de terminar de renderizar, e um 404 lá dentro chegaria como 200.
// As páginas e as ações conferem o admin de novo (duas camadas).
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const sessao = request.cookies.has(NOME_COOKIE_SESSAO)
      ? await auth.api.getSession({ headers: request.headers })
      : null;
    // Professor entra no painel de conteúdo; dinheiro, segurança e professores são só do admin.
    if (!podeAbrirAdmin(sessao?.user.papel as string | undefined, pathname)) {
      // Reescreve para uma rota que não existe: o Next mostra a página 404 com status 404.
      return NextResponse.rewrite(new URL("/_nao-encontrado", request.url), { status: 404 });
    }
    return NextResponse.next();
  }

  if (!request.cookies.has(NOME_COOKIE_SESSAO)) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/painel/:path*",
    "/questoes/:path*",
    "/simulados/:path*",
    "/cursos/:path*",
    "/anotacoes/:path*",
    "/desempenho/:path*",
    "/conta/:path*",
    "/admin",
    "/admin/:path*",
  ],
};
