import "server-only";
import { prisma, registrarAcao } from "@app/db";

/**
 * Limites por aluno e por ação, por minuto. Folgados para quem estuda de verdade
 * (ninguém responde 60 questões num minuto), apertados para robô e para
 * clique repetido em loop.
 */
export const LIMITES = {
  responder: 60,
  respostaSimulado: 240,
  iniciarSimulado: 20,
  finalizarSimulado: 30,
  criarNota: 30,
  salvarNota: 120,
  apagarNota: 60,
  marcarAula: 60,
  pedirCurso: 20,
} as const;

export type Acao = keyof typeof LIMITES;

export async function dentroDoLimite(acao: Acao, usuarioId: string): Promise<boolean> {
  try {
    return (await registrarAcao(prisma, `${acao}:${usuarioId}`)) <= LIMITES[acao];
  } catch (erro) {
    // Falha ao contar não pode derrubar o estudo: registra e deixa passar.
    console.error("[limite] erro ao contar", erro);
    return true;
  }
}

export const MENSAGEM_LIMITE = "Muitas ações seguidas. Espere um minuto e tente de novo.";
