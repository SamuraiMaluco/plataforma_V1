import "server-only";
import { type AmbientePagamento, cifrar, decifrar, prisma } from "@app/db";
import { contaDoTokenMercadoPago } from "@app/validators";
import { cache } from "react";
import { z } from "zod";

// Conta do Mercado Pago que recebe os pagamentos, conectada pelo botão
// "Conectar Mercado Pago" em Administração (OAuth com PKCE). O site guarda os
// tokens cifrados e renova o de acesso sozinho antes de vencer (ele vale 180
// dias). Para o botão existir, a aplicação do Mercado Pago precisa estar
// cadastrada uma vez: MP_CLIENT_ID e MP_CLIENT_SECRET no servidor.
//
// Regras do Ciclo 3 (docs/decisoes-arquiteturais.md, DA-04):
// - uma conta ATIVA recebe os pedidos novos; trocar ou desconectar só desativa,
//   e a conta antiga continua guardada para conferir os pagamentos que recebeu;
// - com conta conectada, falha dela NUNCA cai em outra conta (MP_ACCESS_TOKEN):
//   o pagamento on-line fica indisponível até alguém resolver;
// - MP_ACCESS_TOKEN só vale sem nenhuma conta conectada (desenvolvimento e testes);
// - em produção (MP_AMBIENTE), conta ou token de teste não recebem.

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

/**
 * Ambiente de pagamento deste servidor. MP_AMBIENTE=producao|teste; sem ela,
 * produção quando NODE_ENV=production. Em "producao", pagamento de teste nunca
 * libera curso e conta/token de teste não abrem checkout. Homologação = um
 * servidor separado (banco separado) com MP_AMBIENTE=teste.
 */
export function ambientePagamento(): AmbientePagamento {
  const v = process.env.MP_AMBIENTE;
  if (v === "producao" || v === "teste") return v;
  return process.env.NODE_ENV === "production" ? "producao" : "teste";
}

const contaDoToken = contaDoTokenMercadoPago;

const ehTokenDeTeste = (token: string) => token.startsWith("TEST-");

/** Troca o código da volta do Mercado Pago pelos tokens e guarda (cifrados). */
export async function conectarComCodigo(dados: {
  codigo: string;
  verificador: string;
  teste: boolean;
  adminId: string;
}): Promise<{ contaId: string; contaAnterior: string | null }> {
  if (dados.teste && ambientePagamento() === "producao") {
    throw new Error("Conta de teste não pode receber em produção");
  }
  const t = await pedirToken({
    grant_type: "authorization_code",
    code: dados.codigo,
    redirect_uri: urlRetornoOAuth(),
    code_verifier: dados.verificador,
    ...(dados.teste ? { test_token: true } : {}),
  });
  const agora = new Date();
  const valores = {
    accessToken: cifrar(t.access_token, FINALIDADE_TOKEN),
    refreshToken: t.refresh_token ? cifrar(t.refresh_token, FINALIDADE_TOKEN) : null,
    expiraEm: new Date(Date.now() + t.expires_in * 1000),
    modoTeste: dados.teste,
    conectadoPorId: dados.adminId,
    conectadoEm: agora,
    ativa: true,
    desconectadoEm: null,
    desconectadoPorId: null,
  };
  // Troca de conta: a anterior só deixa de ser a ativa (os pagamentos dela
  // continuam sendo conferidos com o token dela). Tudo numa transação: nunca
  // ficam duas ativas, nem nenhuma no meio da troca.
  return prisma.$transaction(async (tx) => {
    const anterior = await tx.conexaoPagamento.findFirst({
      where: { provedor: PROVEDOR, ativa: true },
      select: { contaId: true },
    });
    await tx.conexaoPagamento.updateMany({
      where: { provedor: PROVEDOR, ativa: true, contaId: { not: t.user_id } },
      data: { ativa: false, desconectadoEm: agora, desconectadoPorId: dados.adminId },
    });
    await tx.conexaoPagamento.upsert({
      where: { provedor_contaId: { provedor: PROVEDOR, contaId: t.user_id } },
      create: { provedor: PROVEDOR, contaId: t.user_id, ...valores },
      update: valores,
    });
    return { contaId: t.user_id, contaAnterior: anterior && anterior.contaId !== t.user_id ? anterior.contaId : null };
  });
}

/** Tira a conta ativa (ela fica no histórico, para conferir os pagamentos que recebeu). */
export async function desconectarMercadoPago(adminId: string): Promise<string | null> {
  const ativa = await prisma.conexaoPagamento.findFirst({
    where: { provedor: PROVEDOR, ativa: true },
    select: { id: true, contaId: true },
  });
  if (!ativa) return null;
  await prisma.conexaoPagamento.updateMany({
    where: { id: ativa.id, ativa: true },
    data: { ativa: false, desconectadoEm: new Date(), desconectadoPorId: adminId },
  });
  return ativa.contaId;
}

/** Situação para a tela do admin (nunca os tokens): a conta ativa e o histórico. */
export async function situacaoConexao() {
  const linhas = await prisma.conexaoPagamento.findMany({
    where: { provedor: PROVEDOR },
    orderBy: [{ ativa: "desc" }, { conectadoEm: "desc" }],
    select: {
      contaId: true,
      expiraEm: true,
      modoTeste: true,
      ativa: true,
      conectadoEm: true,
      desconectadoEm: true,
      atualizadoEm: true,
      conectadoPorId: true,
      desconectadoPorId: true,
    },
  });
  const ids = [...new Set(linhas.flatMap((l) => [l.conectadoPorId, l.desconectadoPorId]).filter(Boolean))] as string[];
  const pessoas = ids.length
    ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } })
    : [];
  const nome = (id: string | null) => pessoas.find((p) => p.id === id)?.name ?? null;
  const historico = linhas.map((l) => ({
    ...l,
    conectadoPor: nome(l.conectadoPorId),
    desconectadoPor: nome(l.desconectadoPorId),
  }));
  return { ativa: historico.find((l) => l.ativa) ?? null, historico };
}

type LinhaConexao = NonNullable<Awaited<ReturnType<typeof prisma.conexaoPagamento.findFirst>>>;

/**
 * Token de uma conta conectada, renovado se estiver perto de vencer. A renovação
 * tem trava por conta: duas requisições juntas não gastam o mesmo refresh token
 * (a segunda espera não; segue com o token atual, que ainda vale).
 */
async function tokenDaConexao(c: LinhaConexao): Promise<string | null> {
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
    return await prisma.$transaction(
      async (tx) => {
        const [trava] = await tx.$queryRaw<{ ok: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtextextended(${`mp-renovar:${c.id}`}, 0)) AS ok`;
        if (!trava?.ok) return falta > 0 ? atual : null;
        // Outra requisição pode ter renovado entre a leitura e a trava.
        const agora = await tx.conexaoPagamento.findUnique({ where: { id: c.id } });
        if (!agora || agora.atualizadoEm.getTime() !== c.atualizadoEm.getTime()) {
          return (agora && decifrar(agora.accessToken, FINALIDADE_TOKEN)) ?? atual;
        }
        const t = await pedirToken({ grant_type: "refresh_token", refresh_token: refresh });
        await tx.conexaoPagamento.update({
          where: { id: c.id },
          data: {
            accessToken: cifrar(t.access_token, FINALIDADE_TOKEN),
            refreshToken: t.refresh_token ? cifrar(t.refresh_token, FINALIDADE_TOKEN) : c.refreshToken,
            expiraEm: new Date(Date.now() + t.expires_in * 1000),
          },
        });
        console.info(JSON.stringify({ mercadopago: "token_renovado" }));
        return t.access_token;
      },
      { timeout: 20_000 },
    );
  } catch (erro) {
    // Ainda vale: segue com o atual e tenta renovar de novo no próximo uso.
    console.error(
      JSON.stringify({ mercadopago: "renovacao_falhou", motivo: erro instanceof Error ? erro.message : "?" }),
    );
    return falta > 0 ? atual : null;
  }
}

export type ContaRecebedora = { contaId: string; modoTeste: boolean; token: string };

/**
 * A conta que recebe os pedidos novos (uma leitura por requisição), ou null se o
 * pagamento on-line não pode funcionar agora. Nunca troca de conta sozinha.
 */
export const contaRecebedora = cache(async (): Promise<ContaRecebedora | null> => {
  const producao = ambientePagamento() === "producao";
  const ativa = await prisma.conexaoPagamento.findFirst({ where: { provedor: PROVEDOR, ativa: true } });
  if (ativa) {
    if (producao && ativa.modoTeste) {
      console.error(JSON.stringify({ mercadopago: "conta_de_teste_em_producao" }));
      return null;
    }
    const token = await tokenDaConexao(ativa);
    // Sem fallback: a conta conectada falhou, o pagamento fica indisponível.
    return token ? { contaId: ativa.contaId, modoTeste: ativa.modoTeste, token } : null;
  }
  const direto = process.env.MP_ACCESS_TOKEN || "";
  if (!direto) return null;
  if (producao && ehTokenDeTeste(direto)) return null;
  const contaId = contaDoToken(direto);
  if (!contaId) {
    console.error(
      JSON.stringify({ mercadopago: "token_sem_conta", dica: "MP_ACCESS_TOKEN não termina no id da conta" }),
    );
    return null;
  }
  return { contaId, modoTeste: ehTokenDeTeste(direto), token: direto };
});

/**
 * Token para consultar pagamentos de UMA conta (a ativa ou uma do histórico):
 * pedido recebido por uma conta antiga continua sendo conferido com o token dela.
 */
export async function tokenDaConta(contaId: string): Promise<string | null> {
  const linha = await prisma.conexaoPagamento.findUnique({
    where: { provedor_contaId: { provedor: PROVEDOR, contaId } },
  });
  if (linha) return tokenDaConexao(linha);
  const direto = process.env.MP_ACCESS_TOKEN || "";
  return direto && contaDoToken(direto) === contaId ? direto : null;
}

/** Todas as contas que podem ter recebido um pagamento (a ativa primeiro). */
export async function contasConhecidas(): Promise<string[]> {
  const linhas = await prisma.conexaoPagamento.findMany({
    where: { provedor: PROVEDOR },
    orderBy: [{ ativa: "desc" }, { conectadoEm: "desc" }],
    select: { contaId: true },
  });
  const contas = linhas.map((l) => l.contaId);
  const direta = contaDoToken(process.env.MP_ACCESS_TOKEN || "");
  if (direta && !contas.includes(direta)) contas.push(direta);
  return contas;
}
