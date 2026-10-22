"use server";

import { prisma } from "@app/db";
import { respostaSchema } from "@app/validators";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { exigirUsuarioNaAcao } from "@/lib/sessao";

export type Correcao =
  | { ok: true; correta: boolean; gabarito: string; comentario: string | null }
  | { ok: false; mensagem: string };

/**
 * Corrige no servidor e só então devolve gabarito e comentário. A tela nunca
 * recebe a alternativa certa antes disso (regra 2 do projeto).
 *
 * Não chama refresh(): com o filtro "que não resolvi", recarregar a página
 * trocaria a questão na hora e o aluno perderia o comentário.
 */
export async function responderQuestao(entrada: unknown): Promise<Correcao> {
  let usuarioId: string;
  try {
    usuarioId = (await exigirUsuarioNaAcao()).id;
  } catch {
    return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para responder." };
  }
  if (!(await dentroDoLimite("responder", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  const v = respostaSchema.safeParse(entrada);
  if (!v.success) return { ok: false, mensagem: v.error.issues[0]?.message ?? "Resposta inválida." };
  const { questaoId, letra } = v.data;

  const questao = await prisma.questao.findUnique({
    where: { id: questaoId },
    select: { status: true, comentario: true, alternativas: { select: { letra: true, correta: true } } },
  });
  // Rascunho, anulada ou inexistente: para o aluno, é tudo "não existe".
  if (questao?.status !== "PUBLICADA") {
    return { ok: false, mensagem: "Esta questão não está mais disponível." };
  }
  const escolhida = questao.alternativas.find((a) => a.letra === letra);
  const certa = questao.alternativas.find((a) => a.correta);
  if (!escolhida) return { ok: false, mensagem: "Escolha uma das alternativas da questão." };
  if (!certa) return { ok: false, mensagem: "Esta questão está sem gabarito. Avise a equipe." };

  try {
    await prisma.resposta.create({ data: { usuarioId, questaoId, letra, correta: escolhida.correta } });
  } catch (erro) {
    console.error("[questoes] erro ao gravar resposta", erro);
    return { ok: false, mensagem: "Não foi possível registrar sua resposta. Tente de novo." };
  }
  return { ok: true, correta: escolhida.correta, gabarito: certa.letra, comentario: questao.comentario };
}
