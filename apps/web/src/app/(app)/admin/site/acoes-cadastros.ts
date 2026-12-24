"use server";

import { prisma } from "@app/db";
import { depoimentoSchema, errosPorCampo, perfilProfessorSchema } from "@app/validators";
import { updateTag } from "next/cache";
import { z } from "zod";
import { exigirAdminNaAcao } from "@/lib/sessao";
import { ETIQUETA_SITE } from "@/lib/site";

// Professores e depoimentos do site. Servidor confere tudo (admin, formato,
// autorização de divulgação para publicar depoimento).

export type RespostaCadastro =
  | { ok: true; mensagem: string; id?: string }
  | { ok: false; mensagem: string; erros?: Record<string, string> };

export async function salvarPerfilProfessor(usuarioId: string, dados: unknown): Promise<RespostaCadastro> {
  await exigirAdminNaAcao();
  const id = z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .parse(usuarioId);
  const r = perfilProfessorSchema.safeParse(dados);
  if (!r.success) return { ok: false, mensagem: "Confira os campos marcados.", erros: errosPorCampo(r.error) };
  // Só quem é (ou foi) da equipe tem apresentação no site.
  const pessoa = await prisma.user.findFirst({
    where: { id, OR: [{ papel: { in: ["ADMIN", "PROFESSOR"] } }, { professorDesde: { not: null } }] },
    select: { id: true },
  });
  if (!pessoa) return { ok: false, mensagem: "Esta pessoa não faz parte da equipe." };
  await prisma.perfilProfessor.upsert({
    where: { usuarioId: id },
    create: { usuarioId: id, ...r.data },
    update: r.data,
  });
  updateTag(ETIQUETA_SITE);
  return {
    ok: true,
    mensagem: r.data.visivelNoSite ? "Salvo. Aparece nas seções de professores do site." : "Salvo (oculto no site).",
  };
}

export async function salvarDepoimento(id: string | null, dados: unknown): Promise<RespostaCadastro> {
  const usuario = await exigirAdminNaAcao();
  const r = depoimentoSchema.safeParse(dados);
  if (!r.success) return { ok: false, mensagem: "Confira os campos marcados.", erros: errosPorCampo(r.error) };
  const { autorizacaoEm, fotoMidiaId, ...resto } = r.data;
  if (fotoMidiaId) {
    const foto = await prisma.midia.findUnique({ where: { id: fotoMidiaId }, select: { tipo: true } });
    if (foto?.tipo !== "IMAGEM")
      return {
        ok: false,
        mensagem: "A foto escolhida não existe mais.",
        erros: { fotoMidiaId: "Escolha outra foto." },
      };
  }
  const data = {
    ...resto,
    fotoMidiaId,
    autorizacaoEm: autorizacaoEm ? new Date(`${autorizacaoEm}T12:00:00-03:00`) : null,
  };
  if (id) {
    const alterado = await prisma.depoimento.updateMany({ where: { id: z.uuid().parse(id) }, data });
    if (!alterado.count) return { ok: false, mensagem: "Este depoimento não existe mais." };
  } else {
    const novo = await prisma.depoimento.create({ data: { ...data, autorId: usuario.id }, select: { id: true } });
    id = novo.id;
  }
  updateTag(ETIQUETA_SITE);
  return {
    ok: true,
    id,
    mensagem: r.data.publicado ? "Depoimento salvo e publicado." : "Depoimento salvo (não publicado).",
  };
}

export async function apagarDepoimento(id: string): Promise<RespostaCadastro> {
  await exigirAdminNaAcao();
  const r = await prisma.depoimento.deleteMany({ where: { id: z.uuid().parse(id) } });
  if (!r.count) return { ok: false, mensagem: "Este depoimento não existe mais." };
  updateTag(ETIQUETA_SITE);
  return { ok: true, mensagem: "Depoimento apagado." };
}
