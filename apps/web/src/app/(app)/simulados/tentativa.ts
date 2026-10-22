import "server-only";
import { prisma } from "@app/db";

// Regras da tentativa que valem tanto para as telas quanto para as ações.

/** Folga para a última resposta enviada no limite do relógio ainda contar. */
export const FOLGA_MS = 15_000;

export function expirou(prazo: Date | null, agora = new Date()): boolean {
  return prazo !== null && agora.getTime() > prazo.getTime() + FOLGA_MS;
}

/** Tentativa do próprio aluno, ou null. De outro aluno também é null: a tela responde 404 (regra 4). */
export function tentativaDoAluno(id: string, usuarioId: string) {
  return prisma.tentativa.findFirst({
    where: { id, usuarioId },
    select: { id: true, simuladoId: true, prazo: true, finalizadaEm: true },
  });
}

/**
 * Fecha a tentativa e corrige. Idempotente: se duas chamadas chegarem juntas
 * (botão + fim do relógio), só a primeira corrige.
 */
export async function finalizar(tentativaId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const fechou = await tx.tentativa.updateMany({
      where: { id: tentativaId, finalizadaEm: null },
      data: { finalizadaEm: new Date() },
    });
    if (fechou.count === 0) return;

    const tentativa = await tx.tentativa.findUniqueOrThrow({
      where: { id: tentativaId },
      select: {
        respostas: { select: { questaoId: true, letra: true } },
        simulado: {
          select: {
            questoes: {
              select: {
                questao: { select: { id: true, alternativas: { where: { correta: true }, select: { letra: true } } } },
              },
            },
          },
        },
      },
    });
    // Corrige contra a lista atual do simulado: questão que a equipe tirou no
    // meio do caminho não conta.
    const gabarito = new Map(
      tentativa.simulado.questoes.map(({ questao }) => [questao.id, questao.alternativas[0]?.letra ?? null]),
    );
    let acertos = 0;
    for (const r of tentativa.respostas) {
      const certa = gabarito.get(r.questaoId);
      if (certa === undefined) continue;
      const correta = certa !== null && r.letra === certa;
      if (correta) acertos++;
      await tx.respostaSimulado.update({
        where: { tentativaId_questaoId: { tentativaId, questaoId: r.questaoId } },
        data: { correta },
      });
    }
    await tx.tentativa.update({ where: { id: tentativaId }, data: { acertos, total: gabarito.size } });
  });
}
