"use server";

import { prisma } from "@app/db";
import { usuarioOpcional } from "@/lib/sessao";
import { VERSAO_TERMOS } from "@/lib/termos";

/** Grava o aceite da versão vigente dos Termos para quem está logado. */
export async function aceitarTermos(aceite: boolean): Promise<{ ok: boolean; mensagem?: string }> {
  const usuario = await usuarioOpcional();
  if (!usuario) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo." };
  if (aceite !== true) return { ok: false, mensagem: "Para continuar, aceite os Termos de uso." };
  await prisma.user.update({
    where: { id: usuario.id },
    data: { termosVersaoAceita: VERSAO_TERMOS, termosAceitosEm: new Date() },
  });
  return { ok: true };
}
