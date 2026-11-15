import "server-only";
import { cifrar, decifrar, prisma } from "@app/db";
import { cache } from "react";
import { z } from "zod";

// Conta do Mercado Pago que recebe os pagamentos, conectada pelo botão
// "Conectar Mercado Pago" em Administração (OAuth com PKCE). O site guarda os
// tokens cifrados e renova o de acesso sozinho antes de vencer (ele vale 180
// dias). Para o botão existir, a aplicação do Mercado Pago precisa estar
// cadastrada uma vez: MP_CLIENT_ID e MP_CLIENT_SECRET no servidor.
// Sem conta conectada, vale MP_ACCESS_TOKEN (desenvolvimento e testes).

const API = (process.env.MP_API_URL || "https://api.mercadopago.com").replace(/\/$/, "");
const AUTH = (process.env.MP_AUTH_URL || "https://auth.mercadopago.com").replace(/\/$/, "");
const CLIENT_ID = process.env.MP_CLIENT_ID ?? "";
const CLIENT_SECRET = process.env.MP_CLIENT_SECRET ?? "";
const PROVEDOR = "mercadopago";
const FINALIDADE_TOKEN = "mercadopago-token";
/** Renova quando faltar menos que isto para vencer. */
const RENOVAR_ANTES_MS = 30 * 24 * 60 * 60 * 1000;

/** Cookie do OAuth em andamento (estado + verificador PKCE, assinado). */
export const COOKIE_OAUTH_MP = "mp_oauth";
export const FINALIDADE_OAUTH_MP = "mercadopago-oauth";

/** A aplicação do Mercado Pago está configurada no servidor (o botão pode aparecer). */
export const conexaoDisponivel = Boolean(CLIENT_ID && CLIENT_SECRET);

export function urlRetornoOAuth(): string {
  return new URL("/api/admin/mercadopago/retorno", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString();
}

export function urlNotificacoes(): string {
  return new URL("/api/pagamentos/mercadopago", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString();
}

/** Página do Mercado Pago onde o admin entra e autoriza a plataforma. */
export function urlDeAutorizacao(estado: string, desafio: string): string {
  const p = new URLSearchParams({
    client_id: CLIENT_ID,
    response_type: "code",
    platform_id: "mp",
    state: estado,
    redirect_uri: urlRetornoOAuth(),
    code_challenge: desafio,
    code_challenge_method: "S256",
  });
  return `${AUTH}/authorization?${p.toString()}`;
}

const respostaToken = z.object({
  access_token: z.string().min(10),
  refresh_token: z.string().min(10).optional(),
  expires_in: z.number().positive(),
  user_id: z.union([z.number(), z.string()]).transform(String),
});

async function pedirToken(corpo: Record<string, string | boolean>) {
  const r = await fetch(`${API}/oauth/token`, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, ...corpo }),
  });
  if (!r.ok) throw new Error(`Mercado Pago recusou o token (${r.status})`);
  return respostaToken.parse(await r.json());
}

/** Troca o código da volta do Mercado Pago pelos tokens e guarda (cifrados). */
export async function conectarComCodigo(dados: {
  codigo: string;
  verificador: string;
  teste: boolean;
  adminId: string;
}): Promise<{ contaId: string }> {
  const t = await pedirToken({
    grant_type: "authorization_code",
    code: dados.codigo,
    redirect_uri: urlRetornoOAuth(),
    code_verifier: dados.verificador,
    ...(dados.teste ? { test_token: true } : {}),
  });
  const valores = {
    contaId: t.user_id,
    accessToken: cifrar(t.access_token, FINALIDADE_TOKEN),
    refreshToken: t.refresh_token ? cifrar(t.refresh_token, FINALIDADE_TOKEN) : null,
    expiraEm: new Date(Date.now() + t.expires_in * 1000),
    modoTeste: dados.teste,
    conectadoPorId: dados.adminId,
    conectadoEm: new Date(),
  };
  await prisma.conexaoPagamento.upsert({
    where: { provedor: PROVEDOR },
    create: { provedor: PROVEDOR, ...valores },
    update: valores,
  });
  return { contaId: t.user_id };
}

export async function desconectarMercadoPago(): Promise<boolean> {
  const r = await prisma.conexaoPagamento.deleteMany({ where: { provedor: PROVEDOR } });
  return r.count > 0;
}

/** Situação da conexão para a tela do admin (nunca os tokens). */
export async function situacaoConexao() {
  const c = await prisma.conexaoPagamento.findUnique({
    where: { provedor: PROVEDOR },
    select: {
      contaId: true,
      expiraEm: true,
      modoTeste: true,
      conectadoEm: true,
      atualizadoEm: true,
      conectadoPorId: true,
    },
  });
  if (!c) return null;
  const por = c.conectadoPorId
    ? await prisma.user.findUnique({ where: { id: c.conectadoPorId }, select: { name: true } })
    : null;
  return { ...c, conectadoPor: por?.name ?? null };
}

/**
 * Token de acesso da conta conectada, renovado se estiver perto de vencer.
 * Duas requisições renovando juntas: só uma grava (trava pela data de atualização).
 */
async function tokenDaConexao(): Promise<string | null> {
  const c = await prisma.conexaoPagamento.findUnique({ where: { provedor: PROVEDOR } });
  if (!c) return null;
  const atual = decifrar(c.accessToken, FINALIDADE_TOKEN);
  if (!atual) {
    console.error(
      JSON.stringify({ mercadopago: "token_ilegivel", dica: "SECURITY_HASH_SECRET mudou? Conecte de novo." }),
    );
    return null;
  }
  const falta = c.expiraEm.getTime() - Date.now();
  if (falta > RENOVAR_ANTES_MS || !c.refreshToken || !conexaoDisponivel) return falta > 0 ? atual : null;
  const refresh = decifrar(c.refreshToken, FINALIDADE_TOKEN);
  if (!refresh) return falta > 0 ? atual : null;
  try {
    const t = await pedirToken({ grant_type: "refresh_token", refresh_token: refresh });
    await prisma.conexaoPagamento.updateMany({
      where: { provedor: PROVEDOR, atualizadoEm: c.atualizadoEm },
      data: {
        accessToken: cifrar(t.access_token, FINALIDADE_TOKEN),
        refreshToken: t.refresh_token ? cifrar(t.refresh_token, FINALIDADE_TOKEN) : c.refreshToken,
        expiraEm: new Date(Date.now() + t.expires_in * 1000),
      },
    });
    console.info(JSON.stringify({ mercadopago: "token_renovado" }));
    return t.access_token;
  } catch (erro) {
    // Ainda vale: segue com o atual e tenta renovar de novo no próximo uso.
    console.error(
      JSON.stringify({ mercadopago: "renovacao_falhou", motivo: erro instanceof Error ? erro.message : "?" }),
    );
    return falta > 0 ? atual : null;
  }
}

/** Token que o site usa: a conta conectada; sem ela, MP_ACCESS_TOKEN. Uma leitura por requisição. */
export const tokenMercadoPago = cache(async (): Promise<string | null> => {
  return (await tokenDaConexao()) ?? (process.env.MP_ACCESS_TOKEN || null);
});
