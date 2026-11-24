"use server";

import { randomBytes } from "node:crypto";
import { hashToken, normalizarEmail, prisma } from "@app/db";
import { aceiteConviteSchema, errosPorCampo } from "@app/validators";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { gerarHashSenha } from "@/lib/conta";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";
import { usuarioOpcional } from "@/lib/sessao";
import { VERSAO_TERMOS } from "@/lib/termos";

// Aceite do convite de professor. O token vem do link do e-mail (o banco tem
// só o hash). O e-mail da conta é sempre o do convite: ninguém escolhe outro.

export type RespostaConvite = { ok: false; mensagem?: string; erros?: Record<string, string> };

const TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

export type SituacaoConvite =
  | { ok: true; id: string; nome: string; email: string }
  | { ok: false; motivo: "invalido" | "expirado" | "usado" | "cancelado" };

export async function lerConvite(token: string): Promise<SituacaoConvite> {
  if (!TOKEN.test(token)) return { ok: false, motivo: "invalido" };
  const c = await prisma.conviteProfessor.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!c) return { ok: false, motivo: "invalido" };
  if (c.aceitoEm) return { ok: false, motivo: "usado" };
  if (c.canceladoEm) return { ok: false, motivo: "cancelado" };
  if (c.expiraEm <= new Date()) return { ok: false, motivo: "expirado" };
  return { ok: true, id: c.id, nome: c.nome, email: c.email };
}

const MENSAGEM_LINK = "Este convite não vale mais. Peça um link novo a quem convidou você.";

/** Quem ainda não tem conta: cria a conta já como professor (o e-mail está provado pelo link). */
export async function aceitarComCadastro(_: RespostaConvite | null, fd: FormData): Promise<RespostaConvite> {
  const cabecalhos = await headers();
  const limite = await verificarLimite("CONVITE", { cabecalhos });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  const token = String(fd.get("token") ?? "");
  const convite = await lerConvite(token);
  if (!convite.ok) return { ok: false, mensagem: MENSAGEM_LINK };
  const v = aceiteConviteSchema.safeParse({
    nome: fd.get("nome"),
    senha: fd.get("senha"),
    aceiteTermos: fd.get("aceiteTermos") ?? undefined,
  });
  if (!v.success) return { ok: false, erros: errosPorCampo(v.error) };
  const email = normalizarEmail(convite.email);
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return {
      ok: false,
      mensagem: "Já existe uma conta com este e-mail. Entre com ela e abra o link do convite de novo.",
    };
  }
  const hash = await gerarHashSenha(v.data.senha);
  const agora = new Date();
  const usuarioId = randomBytes(16).toString("base64url");
  const criado = await prisma.$transaction(async (tx) => {
    // Marca o convite primeiro: dois envios ao mesmo tempo, só um passa.
    const { count } = await tx.conviteProfessor.updateMany({
      where: { id: convite.id, aceitoEm: null, canceladoEm: null, expiraEm: { gt: agora } },
      data: { aceitoEm: agora, aceitoPorId: usuarioId },
    });
    if (count !== 1) return false;
    await tx.user.create({
      data: {
        id: usuarioId,
        name: v.data.nome,
        email,
        emailVerified: true,
        papel: "PROFESSOR",
        professorDesde: agora,
        termosVersaoAceita: VERSAO_TERMOS,
        termosAceitosEm: agora,
        accounts: {
          create: {
            id: randomBytes(16).toString("base64url"),
            accountId: usuarioId,
            providerId: "credential",
            password: hash,
          },
        },
      },
    });
    return true;
  });
  if (!criado) return { ok: false, mensagem: MENSAGEM_LINK };
  await registrarEvento("PROFESSOR_ACEITOU", { cabecalhos, usuarioId, email, detalhe: "conta_nova" });
  redirect("/entrar?aviso=professor");
}

/** Quem já tem conta (logado com o e-mail do convite): a conta passa a ser de professor. */
export async function aceitarLogado(_: RespostaConvite | null, fd: FormData): Promise<RespostaConvite> {
  const cabecalhos = await headers();
  const limite = await verificarLimite("CONVITE", { cabecalhos });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  const usuario = await usuarioOpcional();
  if (!usuario) return { ok: false, mensagem: "Entre na sua conta primeiro." };
  const convite = await lerConvite(String(fd.get("token") ?? ""));
  if (!convite.ok) return { ok: false, mensagem: MENSAGEM_LINK };
  if (normalizarEmail(usuario.email) !== normalizarEmail(convite.email)) {
    return { ok: false, mensagem: "Este convite é para outro e-mail. Saia e entre com a conta do convite." };
  }
  const agora = new Date();
  const feito = await prisma.$transaction(async (tx) => {
    const { count } = await tx.conviteProfessor.updateMany({
      where: { id: convite.id, aceitoEm: null, canceladoEm: null, expiraEm: { gt: agora } },
      data: { aceitoEm: agora, aceitoPorId: usuario.id },
    });
    if (count !== 1) return false;
    const atual = await tx.user.findUniqueOrThrow({
      where: { id: usuario.id },
      select: { papel: true, professorDesde: true },
    });
    // Admin continua admin (já é professor também).
    if (atual.papel === "ALUNO") {
      await tx.user.update({
        where: { id: usuario.id },
        data: { papel: "PROFESSOR", professorDesde: atual.professorDesde ?? agora, professorRevogadoEm: null },
      });
    }
    return true;
  });
  if (!feito) return { ok: false, mensagem: MENSAGEM_LINK };
  await registrarEvento("PROFESSOR_ACEITOU", { cabecalhos, usuarioId: usuario.id, detalhe: "conta_existente" });
  redirect("/admin");
}
