"use server";

import { gerarToken, hashToken, normalizarEmail, prisma } from "@app/db";
import { conviteSchema, MENSAGEM_EMAIL_INDISPONIVEL, VALIDADE_CONVITE_DIAS } from "@app/validators";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { urlDoSite } from "@/lib/conta";
import { emailComBotao, emailHabilitado, enviarEmail } from "@/lib/email";
import { NOME_APP } from "@/lib/marca";
import { registrarEvento } from "@/lib/seguranca";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Professores: só o admin convida, reenvia, cancela, revoga e reativa.
// O link do convite leva o token puro; o banco guarda só o hash.

const idSchema = z.uuid();
const VALIDADE_MS = VALIDADE_CONVITE_DIAS * 24 * 60 * 60 * 1000;

function enviarConvite(email: string, nome: string, token: string) {
  const url = urlDoSite(`/convite/${token}`);
  const { texto, html } = emailComBotao({
    titulo: `Você foi convidado para ser professor no ${NOME_APP}`,
    paragrafo: `Olá, ${nome}! Crie seu acesso de professor para montar cursos, aulas e simulados com o seu nome. O link vale por ${VALIDADE_CONVITE_DIAS} dias.`,
    botao: "Criar meu acesso de professor",
    url,
  });
  // Depois da resposta: o tempo dela não depende do envio.
  after(async () => {
    try {
      await enviarEmail({ para: email, assunto: `Convite para professor no ${NOME_APP}`, texto, html });
    } catch (erro) {
      console.error("[professores] falha ao enviar convite", erro instanceof Error ? erro.message : "");
    }
  });
}

export async function convidarProfessor(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (!emailHabilitado()) {
    return {
      ok: false,
      valores: lerFormulario(fd),
      mensagem: `${MENSAGEM_EMAIL_INDISPONIVEL} O convite não pode ser enviado agora.`,
    };
  }
  const valores = lerFormulario(fd);
  const v = conviteSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const email = normalizarEmail(v.data.email);
  const conta = await prisma.user.findUnique({ where: { email }, select: { papel: true } });
  if (conta && (conta.papel === "PROFESSOR" || conta.papel === "ADMIN")) {
    return { ok: false, erros: { email: "Esta pessoa já faz parte da equipe." }, valores };
  }
  const token = gerarToken();
  const r = await gravar(
    async () => {
      const agora = new Date();
      await prisma.$transaction([
        // Convite novo para o mesmo e-mail: o anterior deixa de valer.
        prisma.conviteProfessor.updateMany({
          where: { email, aceitoEm: null, canceladoEm: null },
          data: { canceladoEm: agora },
        }),
        prisma.conviteProfessor.create({
          data: {
            nome: v.data.nome,
            email,
            tokenHash: hashToken(token),
            criadoPorId: admin.id,
            expiraEm: new Date(agora.getTime() + VALIDADE_MS),
          },
        }),
      ]);
      refresh();
      return { ok: true, mensagem: `Convite enviado para ${email}.` };
    },
    {},
    valores,
  );
  if (r.ok) {
    enviarConvite(email, v.data.nome, token);
    await registrarEvento("PROFESSOR_CONVIDADO", { cabecalhos: await headers(), usuarioId: admin.id, email });
  }
  return r;
}

/** Gera um link novo (o antigo deixa de valer) e manda de novo. */
export async function reenviarConvite(id: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (!emailHabilitado()) {
    return { ok: false, mensagem: `${MENSAGEM_EMAIL_INDISPONIVEL} O convite não pode ser enviado agora.` };
  }
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Convite inválido." };
  const c = await prisma.conviteProfessor.findUnique({ where: { id } });
  if (!c || c.aceitoEm || c.canceladoEm) return { ok: false, mensagem: "Este convite não está mais pendente." };
  const token = gerarToken();
  const r = await gravar(async () => {
    await prisma.conviteProfessor.update({
      where: { id },
      data: { tokenHash: hashToken(token), expiraEm: new Date(Date.now() + VALIDADE_MS) },
    });
    refresh();
    return { ok: true, mensagem: `Convite reenviado para ${c.email}.` };
  }, {});
  if (r.ok) {
    enviarConvite(c.email, c.nome, token);
    await registrarEvento("PROFESSOR_CONVIDADO", {
      cabecalhos: await headers(),
      usuarioId: admin.id,
      email: c.email,
      detalhe: "reenvio",
    });
  }
  return r;
}

export async function cancelarConvite(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Convite inválido." };
  return gravar(async () => {
    const { count } = await prisma.conviteProfessor.updateMany({
      where: { id, aceitoEm: null, canceladoEm: null },
      data: { canceladoEm: new Date() },
    });
    refresh();
    return count
      ? { ok: true, mensagem: "Convite cancelado: o link não vale mais." }
      : { ok: false, mensagem: "Este convite não está mais pendente." };
  }, {});
}

/**
 * Tira o acesso de professor: a conta volta a ser de aluno e todas as sessões
 * dela caem na hora. O conteúdo que ele criou continua, com o crédito.
 */
export async function revogarProfessor(usuarioId: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (typeof usuarioId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(usuarioId)) {
    return { ok: false, mensagem: "Conta inválida." };
  }
  const r = await gravar(async () => {
    const feito = await prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: usuarioId, papel: "PROFESSOR" },
        data: { papel: "ALUNO", professorRevogadoEm: new Date() },
      });
      if (count) await tx.session.deleteMany({ where: { userId: usuarioId } });
      return count > 0;
    });
    refresh();
    return feito
      ? { ok: true, mensagem: "Acesso revogado. A pessoa saiu de todas as sessões." }
      : { ok: false, mensagem: "Esta conta não é de professor." };
  }, {});
  if (r.ok) {
    const cabecalhos = await headers();
    await registrarEvento("PROFESSOR_REVOGADO", { cabecalhos, usuarioId, detalhe: `por:${admin.id.slice(0, 12)}` });
    await registrarEvento("SESSAO_REVOGADA", { cabecalhos, usuarioId, detalhe: "acesso_professor_revogado" });
  }
  return r;
}

export async function reativarProfessor(usuarioId: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (typeof usuarioId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(usuarioId)) {
    return { ok: false, mensagem: "Conta inválida." };
  }
  const r = await gravar(async () => {
    const { count } = await prisma.user.updateMany({
      where: { id: usuarioId, papel: "ALUNO", professorDesde: { not: null } },
      data: { papel: "PROFESSOR", professorRevogadoEm: null },
    });
    refresh();
    return count
      ? { ok: true, mensagem: "Acesso de professor reativado. Ele já pode entrar." }
      : { ok: false, mensagem: "Esta conta não pode ser reativada." };
  }, {});
  if (r.ok) {
    await registrarEvento("PROFESSOR_REATIVADO", {
      cabecalhos: await headers(),
      usuarioId,
      detalhe: `por:${admin.id.slice(0, 12)}`,
    });
  }
  return r;
}
