import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Redirecionamento rápido para quem nem tem cookie de sessão. NÃO é a checagem
// de segurança: a sessão é validada de verdade no servidor (lib/sessao.ts).
//
// Só protegemos a área logada aqui. Mandar quem tem cookie para fora de
// /entrar criaria um laço infinito quando o cookie é inválido ou expirou:
// /painel recusa e manda para /entrar, que mandaria de volta para /painel.
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL("/entrar", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/painel/:path*"],
};
