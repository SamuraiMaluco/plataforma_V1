"use server";

import {
  assinarVinculo,
  criarTokenConta,
  hashToken,
  prisma,
  trocarSenhaDaConta,
  VALIDADE_TROCA_EMAIL_MS,
} from "@app/db";
import { MENSAGEM_EMAIL_INDISPONIVEL, trocarEmailSchema, trocarSenhaSchema } from "@app/validators";
import { cookies, headers } from "next/headers";
import { after } from "next/server";
import {
  apagarCookieSessao,
  avisarMudanca,
  gerarHashSenha,
  hashSenhaDaConta,
  senhaConfere,
  urlDoSite,
} from "@/lib/conta";
import { COOKIE_SEGURO } from "@/lib/cookies-sessao";
import { emailComBotao, emailHabilitado, enviarEmail } from "@/lib/email";
import { COOKIE_VINCULO, googleLigado, VALIDADE_VINCULO_MS } from "@/lib/google";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";
import { exigirUsuarioNaAcao, idDaSessaoAtual } from "@/lib/sessao";

export type RespostaConta =
  | { ok: true; mensagem?: string; sair?: boolean }
  | { ok: false; mensagem: string; erros?: Record<string, string> };

/**
 * Troca de senha: exige a atual, recusa a mesma senha, grava, derruba TODAS as
 * sessões (inclusive esta) e pede login de novo.
 */
export async function trocarSenha(dados: {
  senhaAtual: string;
  senha: string;
  confirmacao: string;
}): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  const cabecalhos = await headers();
  const limite = await verificarLimite("TROCA_SENHA", { cabecalhos, usuarioId: usuario.id });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };

  const v = trocarSenhaSchema.safeParse(dados);
  if (!v.success) {
    const erros: Record<string, string> = {};
    for (const i of v.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, mensagem: "Confira os campos.", erros };
  }
  const hashAtual = await hashSenhaDaConta(usuario.id);
  if (!hashAtual) {
    return { ok: false, mensagem: "Sua conta ainda não tem senha. Use “Esqueci minha senha” para criar uma." };
  }
  if (!(await senhaConfere(hashAtual, v.data.senhaAtual))) {
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "A senha atual está incorreta." } };
  }
  // O schema já recusa texto igual; aqui vale também para a senha guardada.
  if (await senhaConfere(hashAtual, v.data.senha)) {
    return {
      ok: false,
      mensagem: "Confira os campos.",
      erros: { senha: "A nova senha precisa ser diferente da atual." },
    };
  }

  await trocarSenhaDaConta(prisma, usuario.id, await gerarHashSenha(v.data.senha));
  await registrarEvento("SENHA_ALTERADA", { cabecalhos, usuarioId: usuario.id });
  await registrarEvento("SESSAO_REVOGADA", { cabecalhos, usuarioId: usuario.id, detalhe: "troca_de_senha" });
  await apagarCookieSessao();
  after(async () => {
    try {
      await avisarMudanca(
        usuario.email,
        "Sua senha foi alterada",
        "A senha da sua conta acabou de ser alterada em Minha conta.",
      );
    } catch (erro) {
      console.error("[conta] falha ao avisar a troca de senha", erro instanceof Error ? erro.message : "");
    }
  });
  return { ok: true, sair: true };
}

/** Encerra uma sessão da própria pessoa (a conferência de dono é o where). */
export async function encerrarSessao(id: string): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  // Id de sessão do Better Auth: texto simples. Nada de objeto (operador do Prisma) nem texto gigante.
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) return { ok: false, mensagem: "Sessão inválida." };
  const atual = await idDaSessaoAtual();
  const { count } = await prisma.session.deleteMany({ where: { id, userId: usuario.id } });
  if (count === 0) return { ok: false, mensagem: "Essa sessão já tinha sido encerrada." };
  await registrarEvento("SESSAO_REVOGADA", {
    cabecalhos: await headers(),
    usuarioId: usuario.id,
    detalhe: id === atual ? "esta_sessao" : "uma_sessao",
  });
  if (id === atual) {
    await apagarCookieSessao();
    return { ok: true, sair: true };
  }
  return { ok: true, mensagem: "Sessão encerrada." };
}

/** Encerra todas as sessões menos esta. */
export async function encerrarOutrasSessoes(): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  const atual = await idDaSessaoAtual();
  const { count } = await prisma.session.deleteMany({
    where: { userId: usuario.id, ...(atual ? { id: { not: atual } } : {}) },
  });
  if (count > 0) {
    await registrarEvento("SESSAO_REVOGADA", { cabecalhos: await headers(), usuarioId: usuario.id, detalhe: "outras" });
  }
  return {
    ok: true,
    mensagem:
      count === 0
        ? "Não havia outras sessões abertas."
        : count === 1
          ? "1 sessão encerrada."
          : `${count} sessões encerradas.`,
  };
}

/** Sai de todos os aparelhos, inclusive deste. */
export async function encerrarTodasSessoes(): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  await prisma.session.deleteMany({ where: { userId: usuario.id } });
  await registrarEvento("SESSAO_REVOGADA", { cabecalhos: await headers(), usuarioId: usuario.id, detalhe: "todas" });
  await apagarCookieSessao();
  return { ok: true, sair: true };
}

/**
 * Pedido de troca do e-mail de acesso. Exige a senha atual. A troca só vale
 * depois do clique no link enviado ao endereço NOVO (prova que ele é seu); o
 * endereço antigo recebe um aviso. A resposta não diz se o endereço novo já
 * tem conta (o link simplesmente não é enviado).
 */
export async function pedirTrocaEmail(dados: { novoEmail: string; senhaAtual: string }): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  // Sem envio de e-mail o endereço novo não teria como ser confirmado.
  if (!emailHabilitado()) {
    return { ok: false, mensagem: `${MENSAGEM_EMAIL_INDISPONIVEL} A troca de e-mail volta quando o envio for ligado.` };
  }
  const cabecalhos = await headers();
  const limite = await verificarLimite("TROCA_EMAIL", { cabecalhos, usuarioId: usuario.id });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };

  const v = trocarEmailSchema.safeParse(dados);
  if (!v.success) {
    const erros: Record<string, string> = {};
    for (const i of v.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, mensagem: "Confira os campos.", erros };
  }
  const novo = v.data.novoEmail;
  if (novo === usuario.email.toLowerCase()) {
    return { ok: false, mensagem: "Confira os campos.", erros: { novoEmail: "Esse já é o seu e-mail." } };
  }
  const hash = await hashSenhaDaConta(usuario.id);
  if (!hash) {
    return { ok: false, mensagem: "Sua conta ainda não tem senha. Use “Esqueci minha senha” para criar uma." };
  }
  if (!(await senhaConfere(hash, v.data.senhaAtual))) {
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "A senha atual está incorreta." } };
  }

  const resposta: RespostaConta = {
    ok: true,
    mensagem: `Enviamos um link de confirmação para ${novo}, se ele puder ser usado. O link vale por 1 hora; seu e-mail só muda depois do clique.`,
  };
  const ocupado = await prisma.user.findUnique({ where: { email: novo }, select: { id: true } });
  if (ocupado) return resposta;

  const token = await criarTokenConta(prisma, {
    usuarioId: usuario.id,
    tipo: "TROCAR_EMAIL",
    validadeMs: VALIDADE_TROCA_EMAIL_MS,
    novoEmail: novo,
  });
  after(async () => {
    try {
      const { texto, html } = emailComBotao({
        titulo: "Confirme seu novo e-mail",
        paragrafo: `Olá, ${usuario.nome}. Confirme que este é o novo e-mail de acesso da sua conta. O link vale por 1 hora.`,
        botao: "Confirmar novo e-mail",
        url: urlDoSite(`/confirmar-email?token=${token}`),
      });
      await enviarEmail({
        para: novo,
        assunto: "Confirme seu novo e-mail",
        texto,
        html,
        idempotencia: `email-${hashToken(token)}`,
      });
      await avisarMudanca(
        usuario.email,
        "Pedido de troca de e-mail",
        `Pediram para trocar o e-mail de acesso da sua conta para ${mascararEmail(novo)}. Nada muda até o novo endereço ser confirmado.`,
      );
    } catch (erro) {
      console.error("[conta] falha ao enviar a confirmação de e-mail", erro instanceof Error ? erro.message : "");
    }
  });
  return resposta;
}

/** "fulano@gmail.com" -> "fu***@gmail.com" (para o aviso ao endereço antigo). */
function mascararEmail(email: string): string {
  const [nome = "", dominio = ""] = email.split("@");
  return `${nome.slice(0, 2)}***@${dominio}`;
}

/**
 * Primeiro passo para conectar o Google: confirma a senha e deixa, por 5
 * minutos, uma prova assinada (cookie HttpOnly) presa a esta sessão. Sem ela, o
 * servidor recusa iniciar o vínculo (hook /link-social em lib/auth.ts).
 */
export async function prepararVinculoGoogle(senhaAtual: string): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  if (!googleLigado) return { ok: false, mensagem: "O login com Google não está disponível." };
  const cabecalhos = await headers();
  const limite = await verificarLimite("OAUTH_VINCULO", { cabecalhos, usuarioId: usuario.id });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  if (typeof senhaAtual !== "string" || senhaAtual.length === 0 || senhaAtual.length > 128) {
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "Informe a senha atual." } };
  }
  const hash = await hashSenhaDaConta(usuario.id);
  if (!hash || !(await senhaConfere(hash, senhaAtual))) {
    return { ok: false, mensagem: "Confira os campos.", erros: { senhaAtual: "A senha atual está incorreta." } };
  }
  const sessaoId = await idDaSessaoAtual();
  if (!sessaoId) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  (await cookies()).set(COOKIE_VINCULO, assinarVinculo(usuario.id, sessaoId, VALIDADE_VINCULO_MS), {
    httpOnly: true,
    secure: COOKIE_SEGURO,
    sameSite: "lax",
    path: "/",
    maxAge: Math.floor(VALIDADE_VINCULO_MS / 1000),
  });
  return { ok: true };
}

/** Desconecta o Google. Nunca o último jeito de entrar: sem senha, crie uma antes. */
export async function desconectarGoogle(): Promise<RespostaConta> {
  const usuario = await exigirUsuarioNaAcao();
  const contas = await prisma.account.findMany({
    where: { userId: usuario.id },
    select: { id: true, providerId: true, password: true },
  });
  const google = contas.find((c) => c.providerId === "google");
  if (!google) return { ok: false, mensagem: "O Google já não está conectado." };
  const temSenha = contas.some((c) => c.providerId === "credential" && c.password);
  if (!temSenha) {
    return {
      ok: false,
      mensagem: "O Google é o único jeito de entrar na sua conta. Crie uma senha antes (Esqueci minha senha).",
    };
  }
  await prisma.account.deleteMany({ where: { id: google.id, userId: usuario.id } });
  await registrarEvento("OAUTH_DESVINCULADO", {
    cabecalhos: await headers(),
    usuarioId: usuario.id,
    detalhe: "google",
  });
  return { ok: true, mensagem: "Google desconectado. Entre com e-mail e senha daqui em diante." };
}
