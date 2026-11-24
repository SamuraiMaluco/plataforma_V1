"use server";

import { prisma } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { gravar, type Resultado } from "@/lib/acao";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Trocar o autor de um curso, aula ou simulado: só o admin. O autor precisa
// ser da equipe (ou alguém que já foi professor). Vazio = sem autor.

const entrada = z.object({
  tipo: z.enum(["CURSO", "AULA", "SIMULADO"]),
  id: z.uuid(),
  autorId: z.string().trim().min(1).max(64).nullable(),
});

export async function definirAutor(tipo: string, id: string, autorId: string | null): Promise<Resultado> {
  await exigirAdminNaAcao();
  const v = entrada.safeParse({ tipo, id, autorId });
  if (!v.success) return { ok: false, mensagem: "Dados inválidos." };
  if (v.data.autorId) {
    const pessoa = await prisma.user.findFirst({
      where: {
        id: v.data.autorId,
        OR: [{ papel: { in: ["ADMIN", "PROFESSOR"] } }, { professorDesde: { not: null } }],
      },
      select: { id: true },
    });
    if (!pessoa) return { ok: false, mensagem: "Escolha alguém da equipe." };
  }
  const dados = { autorId: v.data.autorId };
  return gravar(async () => {
    if (v.data.tipo === "CURSO") await prisma.concurso.update({ where: { id: v.data.id }, data: dados });
    else if (v.data.tipo === "AULA") await prisma.aula.update({ where: { id: v.data.id }, data: dados });
    else await prisma.simulado.update({ where: { id: v.data.id }, data: dados });
    refresh();
    return { ok: true, mensagem: v.data.autorId ? "Autor salvo." : "Agora sem autor." };
  }, {});
}
