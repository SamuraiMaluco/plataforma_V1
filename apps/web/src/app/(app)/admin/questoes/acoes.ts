"use server";

import { prisma } from "@app/db";
import { alternativasParaGravar, errosPorCampo, questaoSchema } from "@app/validators";
import { refresh } from "next/cache";
import { z } from "zod";
import { gravar, type Resultado } from "@/lib/acao";
import { exigirAdminNaAcao } from "@/lib/sessao";

/**
 * Cria (sem id) ou atualiza uma questão inteira: dados, alternativas e assuntos,
 * numa transação só. Ou grava tudo, ou nada.
 */
export async function salvarQuestao(entrada: unknown, id?: string): Promise<Resultado> {
  const admin = await exigirAdminNaAcao();
  if (id !== undefined && !z.uuid().safeParse(id).success) return { ok: false, mensagem: "Questão inválida." };

  const v = questaoSchema.safeParse(entrada);
  if (!v.success) return { ok: false, erros: errosPorCampo(v.error), mensagem: "Confira os campos marcados." };
  const q = v.data;

  // Regras que dependem do banco: assuntos da mesma disciplina, origem existente.
  if (q.assuntoIds.length > 0) {
    const validos = await prisma.assunto.count({ where: { id: { in: q.assuntoIds }, disciplinaId: q.disciplinaId } });
    if (validos !== q.assuntoIds.length) {
      return { ok: false, erros: { assuntoIds: "Algum assunto não pertence a esta disciplina." } };
    }
  }
  if (q.bancaId && !(await prisma.banca.findUnique({ where: { id: q.bancaId }, select: { id: true } }))) {
    return { ok: false, erros: { bancaId: "Banca não encontrada." } };
  }
  if (q.orgaoId && !(await prisma.orgao.findUnique({ where: { id: q.orgaoId }, select: { id: true } }))) {
    return { ok: false, erros: { orgaoId: "Órgão não encontrado." } };
  }
  // Aluno pode estar fazendo um simulado publicado: a questão não volta a rascunho.
  if (id && q.status === "RASCUNHO") {
    const emUso = await prisma.simuladoQuestao.count({ where: { questaoId: id, simulado: { status: "PUBLICADO" } } });
    if (emUso > 0) {
      return {
        ok: false,
        erros: { status: "Está em simulado publicado. Para tirar do ar, marque como anulada ou desatualizada." },
      };
    }
  }

  const dados = {
    tipo: q.tipo,
    status: q.status,
    enunciado: q.enunciado,
    comentario: q.comentario || null,
    disciplinaId: q.disciplinaId,
    bancaId: q.bancaId ?? null,
    orgaoId: q.orgaoId ?? null,
    ano: q.ano ?? null,
  };
  const alternativas = alternativasParaGravar(q);
  const assuntos = q.assuntoIds.map((assuntoId) => ({ assuntoId }));

  return gravar(async () => {
    const salva = await prisma.$transaction(async (tx) => {
      if (!id) {
        return tx.questao.create({
          data: {
            ...dados,
            criadoPorId: admin.id,
            alternativas: { create: alternativas },
            assuntos: { create: assuntos },
          },
          select: { id: true, numero: true },
        });
      }
      // Apaga e recria as alternativas: a troca de gabarito nunca passa por um
      // momento com duas corretas (o banco recusaria).
      await tx.alternativa.deleteMany({ where: { questaoId: id } });
      await tx.questaoAssunto.deleteMany({ where: { questaoId: id } });
      return tx.questao.update({
        where: { id },
        data: { ...dados, alternativas: { create: alternativas }, assuntos: { create: assuntos } },
        select: { id: true, numero: true },
      });
    });
    refresh();
    return { ok: true, id: salva.id, mensagem: `Questão Q ${salva.numero} salva.` };
  }, {});
}

/** Só rascunho pode ser apagado. Publicada vira Anulada ou Desatualizada. */
export async function apagarQuestao(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!z.uuid().safeParse(id).success) return { ok: false, mensagem: "Questão inválida." };
  const atual = await prisma.questao.findUnique({ where: { id }, select: { status: true } });
  if (!atual) return { ok: false, mensagem: "Esta questão não existe mais." };
  if (atual.status !== "RASCUNHO") {
    return { ok: false, mensagem: "Só rascunhos podem ser apagados. Marque como anulada ou desatualizada." };
  }
  return gravar(async () => {
    await prisma.questao.delete({ where: { id } });
    refresh();
    return { ok: true };
  }, {});
}
