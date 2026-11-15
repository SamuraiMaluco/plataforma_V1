import { lerValorAssinado } from "@app/db";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { COOKIE_OAUTH_MP, conectarComCodigo, FINALIDADE_OAUTH_MP } from "@/lib/mercadopago-conexao";
import { registrarEvento } from "@/lib/seguranca";
import { idDaSessaoAtual, usuarioOpcional } from "@/lib/sessao";

// Volta da página de autorização do Mercado Pago. Só aceita se: quem chega é
// admin, na MESMA sessão que iniciou, dentro de 10 minutos, com o mesmo
// "state" guardado no cookie assinado (contra CSRF). O código é trocado pelos
// tokens com o verificador PKCE, que nunca saiu do servidor sem assinatura.

const PAGINA = "/admin/financeiro/mercado-pago";

function voltar(resultado: string) {
  const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  return Response.redirect(new URL(`${PAGINA}?${resultado}`, base), 303);
}

export async function GET(requisicao: NextRequest) {
  const admin = await usuarioOpcional();
  if (admin?.papel !== "ADMIN") return new Response("Não encontrado", { status: 404 });

  const jar = await cookies();
  const bruto = lerValorAssinado(jar.get(COOKIE_OAUTH_MP)?.value, FINALIDADE_OAUTH_MP);
  // Uso único: o cookie some agora, dê certo ou não.
  jar.set(COOKIE_OAUTH_MP, "", { path: "/api/admin/mercadopago", maxAge: 0 });

  const url = new URL(requisicao.url);
  if (url.searchParams.get("error")) return voltar("erro=negado");
  if (!bruto) return voltar("erro=expirou");
  let salvo: { e?: string; v?: string; u?: string; s?: string; t?: boolean; x?: number };
  try {
    salvo = JSON.parse(Buffer.from(bruto, "base64url").toString("utf8"));
  } catch {
    return voltar("erro=expirou");
  }
  const codigo = url.searchParams.get("code");
  const estado = url.searchParams.get("state");
  const sessaoId = await idDaSessaoAtual();
  const valido =
    typeof salvo.x === "number" &&
    salvo.x > Date.now() &&
    salvo.u === admin.id &&
    salvo.s === sessaoId &&
    typeof salvo.e === "string" &&
    estado === salvo.e &&
    typeof salvo.v === "string" &&
    typeof codigo === "string" &&
    codigo.length > 0 &&
    codigo.length < 512;
  if (!valido) return voltar("erro=expirou");

  try {
    await conectarComCodigo({ codigo, verificador: salvo.v as string, teste: salvo.t === true, adminId: admin.id });
  } catch (erro) {
    console.error(
      JSON.stringify({ mercadopago: "conexao_falhou", motivo: erro instanceof Error ? erro.message : "?" }),
    );
    return voltar("erro=falhou");
  }
  await registrarEvento("PAGAMENTO_CONECTADO", {
    cabecalhos: requisicao.headers,
    usuarioId: admin.id,
    detalhe: "mercadopago",
  });
  return voltar("conectado=1");
}
