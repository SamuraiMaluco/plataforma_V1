import { toNextJsHandler } from "better-auth/next-js";
import type { NextRequest } from "next/server";
import { DURACAO_MAXIMA_SESSAO_MS } from "@/lib/adapter-seguro";
import { auth } from "@/lib/auth";
import { NOME_COOKIE_SESSAO } from "@/lib/cookies-sessao";

const { GET: getBase, POST: postBase } = toNextJsHandler(auth);
const MAX_AGE_ABSOLUTO = Math.floor(DURACAO_MAXIMA_SESSAO_MS / 1000);

/**
 * Ajusta o cookie da sessão que o Better Auth envia:
 * - Priority=High (o navegador descarta este por último quando falta espaço);
 * - "manter conectado": o cookie vive até o teto absoluto da sessão (90 dias).
 *   Quem decide se ainda vale é o servidor (30 dias sem uso ou 90 desde o
 *   login); assim o cookie não morre antes da sessão por não ter sido renovado.
 * Cookie sem Max-Age (sessão normal) continua sem: some ao fechar o navegador.
 */
function ajustarCookies(resposta: Response): Response {
  const cookies = resposta.headers.getSetCookie();
  if (!cookies.some((c) => c.startsWith(`${NOME_COOKIE_SESSAO}=`))) return resposta;
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.delete("set-cookie");
  for (const c of cookies) {
    if (!c.startsWith(`${NOME_COOKIE_SESSAO}=`)) {
      cabecalhos.append("set-cookie", c);
      continue;
    }
    let novo = c;
    const apagando = /;\s*Max-Age=0(;|$)/i.test(c);
    if (!apagando && /;\s*Max-Age=\d+/i.test(c)) {
      novo = novo.replace(/;\s*Max-Age=\d+/i, `; Max-Age=${MAX_AGE_ABSOLUTO}`).replace(/;\s*Expires=[^;]+/i, "");
    }
    if (!/;\s*Priority=/i.test(novo)) novo += "; Priority=High";
    cabecalhos.append("set-cookie", novo);
  }
  return new Response(resposta.body, { status: resposta.status, statusText: resposta.statusText, headers: cabecalhos });
}

export async function GET(requisicao: NextRequest) {
  return ajustarCookies(await getBase(requisicao));
}

export async function POST(requisicao: NextRequest) {
  return ajustarCookies(await postBase(requisicao));
}
