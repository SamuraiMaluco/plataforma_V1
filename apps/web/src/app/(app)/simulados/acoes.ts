"use server";

import { Prisma, prisma } from "@app/db";
import { LETRAS } from "@app/validators";
import { redirect } from "next/navigation";
import { z } from "zod";
import { acessoDoAluno, podeVerCurso } from "@/lib/acesso";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { exigirUsuario, exigirUsuarioNaAcao } from "@/lib/sessao";
import { expirou, finalizar, tentativaDoAluno } from "./tentativa";

const idSchema = z.uuid();

/** Começa (ou retoma) o simulado e leva o aluno para a prova. */
export async function iniciarTentativa(simuladoId: string): Promise<void> {
  const usuario = await exigirUsuario();
  if (!idSchema.safeParse(simuladoId).success) redirect("/simulados");
  // Robô começando simulado em loop: volta para a página do simulado sem criar nada.
  if (!(await dentroDoLimite("iniciarSimulado", usuario.id))) redirect(`/simulados/${simuladoId}`);
  const simulado = await prisma.simulado.findFirst({
    where: { id: simuladoId, status: "PUBLICADO", concurso: { status: "PUBLICADO" } },
    select: { id: true, concursoId: true, tempoMinutos: true, _count: { select: { questoes: true } } },
  });
  if (!simulado || simulado._count.questoes === 0) redirect("/simulados");
  // Só começa simulado de curso que o aluno tem (tentativa já começada pode terminar).
  if (!podeVerCurso(await acessoDoAluno(usuario.id, usuario.papel), simulado.concursoId)) redirect("/cursos/catalogo");

  const emAndamento = () =>
    prisma.tentativa.findFirst({
      where: { usuarioId: usuario.id, simuladoId, finalizadaEm: null },
      select: { id: true, prazo: true },
    });
  let tentativa = await emAndamento();
  // A que ficou aberta e o tempo acabou: fecha (com o resultado) e começa outra.
  if (tentativa && expirou(tentativa.prazo)) {
    await finalizar(tentativa.id);
    tentativa = null;
  }
  if (!tentativa) {
    try {
      tentativa = await prisma.tentativa.create({
        data: {
          usuarioId: usuario.id,
          simuladoId,
          // O relógio é do servidor: o navegador só mostra a contagem.
          prazo: simulado.tempoMinutos ? new Date(Date.now() + simulado.tempoMinutos * 60_000) : null,
        },
        select: { id: true, prazo: true },
      });
    } catch (erro) {
      // Dois cliques em "Começar": o índice só deixa uma em andamento; usa a que ganhou.
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro;
      tentativa = await emAndamento();
    }
  }
  if (!tentativa) redirect("/simulados");
  redirect(`/simulados/tentativas/${tentativa.id}`);
}

export type RespostaSalva = { ok: true } | { ok: false; mensagem: string; encerrada?: true };

/** Marca, troca ou limpa (letra null) a resposta de uma questão. Nada de gabarito aqui. */
export async function salvarRespostaSimulado(
  tentativaId: string,
  questaoId: string,
  letra: string | null,
): Promise<RespostaSalva> {
  let usuarioId: string;
  try {
    usuarioId = (await exigirUsuarioNaAcao()).id;
  } catch {
    return { ok: false, mensagem: "Sua sessão expirou. Entre de novo; suas respostas salvas continuam lá." };
  }
  if (!(await dentroDoLimite("respostaSimulado", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  const valido = z
    .object({ tentativaId: idSchema, questaoId: idSchema, letra: z.enum(LETRAS).nullable() })
    .safeParse({ tentativaId, questaoId, letra });
  if (!valido.success) return { ok: false, mensagem: "Resposta inválida." };

  const tentativa = await tentativaDoAluno(tentativaId, usuarioId);
  if (!tentativa) return { ok: false, mensagem: "Simulado não encontrado." };
  if (tentativa.finalizadaEm) return { ok: false, mensagem: "Este simulado já foi finalizado.", encerrada: true };
  if (expirou(tentativa.prazo)) {
    await finalizar(tentativa.id);
    return { ok: false, mensagem: "O tempo acabou. Seu simulado foi finalizado.", encerrada: true };
  }

  if (letra === null) {
    await prisma.respostaSimulado.deleteMany({ where: { tentativaId, questaoId } });
    return { ok: true };
  }
  // A questão precisa ser deste simulado e a letra, uma das alternativas dela.
  const alternativa = await prisma.alternativa.findFirst({
    where: { letra, questao: { id: questaoId, simulados: { some: { simuladoId: tentativa.simuladoId } } } },
    select: { id: true },
  });
  if (!alternativa) return { ok: false, mensagem: "Esta alternativa não existe nesta questão." };

  try {
    await prisma.respostaSimulado.upsert({
      where: { tentativaId_questaoId: { tentativaId, questaoId } },
      create: { tentativaId, questaoId, letra },
      update: { letra },
    });
  } catch (erro) {
    console.error("[simulados] erro ao salvar resposta", erro);
    return { ok: false, mensagem: "Não foi possível salvar. Tente de novo." };
  }
  return { ok: true };
}

/** Finaliza a pedido do aluno ou quando o relógio da tela chega a zero. */
export async function finalizarTentativa(tentativaId: string): Promise<{ ok: boolean; mensagem?: string }> {
  let usuarioId: string;
  try {
    usuarioId = (await exigirUsuarioNaAcao()).id;
  } catch {
    return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para finalizar." };
  }
  if (!idSchema.safeParse(tentativaId).success) return { ok: false, mensagem: "Simulado não encontrado." };
  if (!(await dentroDoLimite("finalizarSimulado", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  const tentativa = await tentativaDoAluno(tentativaId, usuarioId);
  if (!tentativa) return { ok: false, mensagem: "Simulado não encontrado." };
  try {
    await finalizar(tentativa.id);
  } catch (erro) {
    console.error("[simulados] erro ao finalizar", erro);
    return { ok: false, mensagem: "Não foi possível finalizar. Tente de novo." };
  }
  return { ok: true };
}
