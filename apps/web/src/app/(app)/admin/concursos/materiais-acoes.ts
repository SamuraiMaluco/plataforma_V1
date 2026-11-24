"use server";

import { prisma } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { gravar, type Resultado } from "@/lib/acao";
import { apagarArquivo } from "@/lib/arquivos";
import { exigirEquipeNaAcao } from "@/lib/sessao";

// Materiais (PDF) do curso. O envio é pela rota api/admin/cursos/[id]/materiais.

const idSchema = z.uuid();

export async function removerMaterialDoCurso(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Material inválido." };
  const m = await prisma.material.findUnique({ where: { id }, select: { arquivoChave: true, concursoId: true } });
  if (!m) return { ok: false, mensagem: "Este material não existe mais." };
  const r = await gravar(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.material.delete({ where: { id } });
      // Renumera 0, 1, 2… para subir/descer continuar funcionando.
      const resto = await tx.material.findMany({
        where: { concursoId: m.concursoId },
        orderBy: { ordem: "asc" },
        select: { id: true, ordem: true },
      });
      for (const [i, item] of resto.entries()) {
        if (item.ordem !== i) await tx.material.update({ where: { id: item.id }, data: { ordem: i } });
      }
    });
    refresh();
    return { ok: true, mensagem: "Material removido." };
  }, {});
  // O arquivo só sai do disco depois que o banco confirmou.
  if (r.ok) await apagarArquivo(m.arquivoChave);
  return r;
}

export async function moverMaterial(id: string, direcao: -1 | 1): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success || (direcao !== -1 && direcao !== 1)) {
    return { ok: false, mensagem: "Material inválido." };
  }
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      const atual = await tx.material.findUnique({
        where: { id },
        select: { ordem: true, concursoId: true, moduloId: true },
      });
      if (!atual) return;
      // Troca com o vizinho do mesmo lugar (curso inteiro ou o mesmo módulo).
      const vizinho = await tx.material.findFirst({
        where: {
          concursoId: atual.concursoId,
          moduloId: atual.moduloId,
          ordem: direcao === -1 ? { lt: atual.ordem } : { gt: atual.ordem },
        },
        orderBy: { ordem: direcao === -1 ? "desc" : "asc" },
        select: { id: true, ordem: true },
      });
      if (!vizinho) return;
      await tx.material.update({ where: { id }, data: { ordem: vizinho.ordem } });
      await tx.material.update({ where: { id: vizinho.id }, data: { ordem: atual.ordem } });
    });
    refresh();
    return { ok: true };
  }, {});
}
