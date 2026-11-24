"use server";

import { prisma } from "@app/db";
import { revisarQuestao } from "@app/validators";
import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo";
import { exigirEquipeNaAcao } from "@/lib/sessao";

type Resposta = { ok: true; publicadas: number } | { ok: false; mensagem: string };

const selecao = {
  id: true,
  tipo: true,
  enunciado: true,
  comentario: true,
  alternativas: { select: { letra: true, texto: true, correta: true } },
  _count: { select: { assuntos: true } },
} as const;

/**
 * Publica rascunhos revisados. O servidor confere de novo as mesmas regras da
 * tela (bloqueios): o botão desabilitado não é a proteção.
 */
export async function publicarPendentes(ids: string[]): Promise<Resposta> {
  await exigirEquipeNaAcao();
  const validos = z.array(z.uuid()).min(1).max(500).safeParse(ids);
  if (!validos.success) return { ok: false, mensagem: "Seleção inválida." };

  const questoes = await prisma.questao.findMany({
    where: { id: { in: validos.data }, status: "RASCUNHO" },
    select: selecao,
  });
  const prontas = questoes.filter((q) => revisarQuestao({ ...q, assuntos: q._count.assuntos }).bloqueios.length === 0);
  if (prontas.length === 0) {
    return {
      ok: false,
      mensagem:
        questoes.length === 0
          ? "Estas questões não estão mais pendentes (alguém publicou ou apagou)."
          : "Ainda há pendências nesta questão. Corrija no editor antes de publicar.",
    };
  }
  const r = await prisma.questao.updateMany({
    where: { id: { in: prontas.map((q) => q.id) }, status: "RASCUNHO" },
    data: { status: "PUBLICADA" },
  });
  updateTag(ETIQUETA_CATALOGO);
  refresh();
  return { ok: true, publicadas: r.count };
}
