"use server";

import { type Prisma, prisma } from "@app/db";
import {
  contarCaracteres,
  DOCUMENTO_VAZIO,
  extrairTexto,
  LIMITE_CARACTERES_NOTA,
  LIMITE_NOTA,
  limparDocumento,
  MAX_NOTAS_POR_ALUNO,
  notaSchema,
} from "@app/validators";
import { refresh } from "next/cache";
import { z } from "zod";
import { acessoDoAluno, podeVerDisciplina } from "@/lib/acesso";
import { dentroDoLimite, MENSAGEM_LIMITE } from "@/lib/limite";
import { exigirUsuarioNaAcao } from "@/lib/sessao";

const idSchema = z.uuid();
type Falha = { ok: false; mensagem: string };

async function aluno(): Promise<string | null> {
  try {
    return (await exigirUsuarioNaAcao()).id;
  } catch {
    return null;
  }
}
const SESSAO: Falha = { ok: false, mensagem: "Sua sessão expirou. Entre de novo; o que já foi salvo continua lá." };

/** Assunto opcional, mas se vier precisa ser da mesma disciplina. */
async function assuntoValido(disciplinaId: string, assuntoId: string | null | undefined) {
  if (!assuntoId) return true;
  if (!idSchema.safeParse(assuntoId).success) return false;
  return Boolean(await prisma.assunto.findFirst({ where: { id: assuntoId, disciplinaId }, select: { id: true } }));
}

export async function criarNota(
  disciplinaId: string,
  assuntoId: string | null,
): Promise<{ ok: true; id: string } | Falha> {
  const usuarioId = await aluno();
  if (!usuarioId) return SESSAO;
  if (!(await dentroDoLimite("criarNota", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!idSchema.safeParse(disciplinaId).success) return { ok: false, mensagem: "Matéria não encontrada." };
  if ((await prisma.nota.count({ where: { usuarioId } })) >= MAX_NOTAS_POR_ALUNO) {
    return {
      ok: false,
      mensagem: `Você chegou a ${MAX_NOTAS_POR_ALUNO} anotações. Apague as que já não usa para criar novas.`,
    };
  }
  const disciplina = await prisma.disciplina.findUnique({ where: { id: disciplinaId }, select: { id: true } });
  if (!disciplina) return { ok: false, mensagem: "Matéria não encontrada." };
  // Anotação nova só em matéria de curso que o aluno tem (as antigas continuam dele).
  const usuario = await exigirUsuarioNaAcao();
  if (!podeVerDisciplina(await acessoDoAluno(usuario.id, usuario.papel), disciplinaId)) {
    return { ok: false, mensagem: "Esta matéria não faz parte dos seus cursos." };
  }
  if (!(await assuntoValido(disciplinaId, assuntoId))) return { ok: false, mensagem: "Assunto inválido." };

  const assunto = assuntoId
    ? await prisma.assunto.findUnique({ where: { id: assuntoId }, select: { nome: true } })
    : null;
  const nota = await prisma.nota.create({
    data: {
      usuarioId,
      disciplinaId,
      assuntoId: assuntoId || null,
      titulo: assunto?.nome ?? "Sem título",
      conteudo: DOCUMENTO_VAZIO,
    },
    select: { id: true },
  });
  refresh();
  return { ok: true, id: nota.id };
}

/** Anotação feita assistindo a uma aula: já nasce na disciplina e no assunto da aula. */
export async function criarNotaDaAula(aulaId: string): Promise<{ ok: true; id: string } | Falha> {
  const usuarioId = await aluno();
  if (!usuarioId) return SESSAO;
  if (!(await dentroDoLimite("criarNota", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!idSchema.safeParse(aulaId).success) return { ok: false, mensagem: "Aula não encontrada." };
  if ((await prisma.nota.count({ where: { usuarioId } })) >= MAX_NOTAS_POR_ALUNO) {
    return {
      ok: false,
      mensagem: `Você chegou a ${MAX_NOTAS_POR_ALUNO} anotações. Apague as que já não usa para criar novas.`,
    };
  }
  // Só aula de um curso que o aluno tem.
  const usuario = await exigirUsuarioNaAcao();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const aula = await prisma.aula.findFirst({
    where: {
      id: aulaId,
      status: "PUBLICADO",
      ...(acesso.admin ? {} : { cursos: { some: { concursoId: { in: [...acesso.cursos] } } } }),
    },
    select: { titulo: true, disciplinaId: true, assuntoId: true },
  });
  if (!aula) return { ok: false, mensagem: "Aula não encontrada." };
  const nota = await prisma.nota.create({
    data: {
      usuarioId,
      disciplinaId: aula.disciplinaId,
      assuntoId: aula.assuntoId,
      aulaId,
      titulo: aula.titulo.slice(0, 120),
      conteudo: DOCUMENTO_VAZIO,
    },
    select: { id: true },
  });
  refresh();
  return { ok: true, id: nota.id };
}

/**
 * O editor manda o documento como texto JSON: os objetos internos do editor não
 * são "objetos simples" e o React não os serializa direto numa Server Action.
 */
function lerConteudo(entrada: unknown): unknown {
  if (!entrada || typeof entrada !== "object" || !("conteudo" in entrada)) return entrada;
  const { conteudo } = entrada as { conteudo: unknown };
  if (typeof conteudo !== "string") return entrada;
  // Corta antes de interpretar: texto gigante nem chega a virar objeto.
  if (conteudo.length > LIMITE_NOTA)
    return { ...entrada, conteudo: { type: "doc", grande: conteudo.slice(0, LIMITE_NOTA + 1) } };
  try {
    return { ...entrada, conteudo: JSON.parse(conteudo) };
  } catch {
    return { ...entrada, conteudo: null };
  }
}

/** Salvamento automático do editor. Só o dono altera: nota de outro aluno = "não encontrada". */
export async function salvarNota(
  id: string,
  entrada: unknown,
): Promise<{ ok: true; salvaEm: string } | (Falha & { erros?: Record<string, string> })> {
  const usuarioId = await aluno();
  if (!usuarioId) return SESSAO;
  if (!(await dentroDoLimite("salvarNota", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Anotação não encontrada." };
  const v = notaSchema.extend({ assuntoId: idSchema.nullable().optional() }).safeParse(lerConteudo(entrada));
  if (!v.success) return { ok: false, mensagem: v.error.issues[0]?.message ?? "Não foi possível salvar." };

  const atual = await prisma.nota.findFirst({
    where: { id, usuarioId },
    select: { disciplinaId: true, conteudo: true },
  });
  if (!atual) return { ok: false, mensagem: "Anotação não encontrada. Ela pode ter sido apagada." };
  if (!(await assuntoValido(atual.disciplinaId, v.data.assuntoId))) return { ok: false, mensagem: "Assunto inválido." };

  // Só o que o editor sabe mostrar vai para o banco (sem link javascript:, sem nó estranho).
  const conteudo = limparDocumento(v.data.conteudo);
  // Acima do limite só passa anotação antiga (de antes do limite) que não cresceu: nada se perde.
  const tamanho = contarCaracteres(conteudo);
  if (tamanho > LIMITE_CARACTERES_NOTA && tamanho > contarCaracteres(atual.conteudo)) {
    return {
      ok: false,
      mensagem: `Anotação rápida tem até ${LIMITE_CARACTERES_NOTA.toLocaleString("pt-BR")} caracteres. Resuma ou crie outra.`,
    };
  }
  const texto = extrairTexto(conteudo);
  try {
    const salva = await prisma.nota.update({
      where: { id },
      data: {
        titulo: v.data.titulo,
        conteudo: conteudo as Prisma.InputJsonValue,
        texto,
        resumo: texto.slice(0, 280),
        ...(v.data.assuntoId !== undefined ? { assuntoId: v.data.assuntoId } : {}),
      },
      select: { atualizadaEm: true },
    });
    return { ok: true, salvaEm: salva.atualizadaEm.toISOString() };
  } catch (erro) {
    console.error("[anotacoes] erro ao salvar", erro);
    return { ok: false, mensagem: "Não foi possível salvar. Tentando de novo…" };
  }
}

export async function apagarNota(id: string): Promise<{ ok: true } | Falha> {
  const usuarioId = await aluno();
  if (!usuarioId) return SESSAO;
  if (!(await dentroDoLimite("apagarNota", usuarioId))) return { ok: false, mensagem: MENSAGEM_LIMITE };
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Anotação não encontrada." };
  const r = await prisma.nota.deleteMany({ where: { id, usuarioId } });
  if (r.count === 0) return { ok: false, mensagem: "Anotação não encontrada." };
  refresh();
  return { ok: true };
}
