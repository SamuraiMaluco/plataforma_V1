"use server";

import { prisma } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { exigirUsuarioNaAcao } from "@/lib/sessao";

type Retorno = { ok: true } | { ok: false; mensagem: string };

/** Marca (ou desmarca) a aula como assistida. Só aula publicada; o aluno é sempre o da sessão. */
export async function marcarAulaAssistida(aulaId: string, assistida: boolean): Promise<Retorno> {
  let usuarioId: string;
  try {
    usuarioId = (await exigirUsuarioNaAcao()).id;
  } catch {
    return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  }
  if (!(await dentroDoLimite("marcarAula", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!z.uuid().safeParse(aulaId).success || typeof assistida !== "boolean") {
    return { ok: false, mensagem: "Aula não encontrada." };
  }
  if (assistida) {
    const aula = await prisma.aula.findFirst({ where: { id: aulaId, status: "PUBLICADO" }, select: { id: true } });
    if (!aula) return { ok: false, mensagem: "Aula não encontrada." };
    // Marcar duas vezes não é erro (clique duplo, duas abas).
    await prisma.aulaAssistida.upsert({
      where: { usuarioId_aulaId: { usuarioId, aulaId } },
      create: { usuarioId, aulaId },
      update: {},
    });
  } else {
    await prisma.aulaAssistida.deleteMany({ where: { usuarioId, aulaId } });
  }
  refresh();
  return { ok: true };
}
