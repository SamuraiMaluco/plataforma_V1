"use server";

import { prisma } from "@app/db";
import { assuntoSchema, bancaSchema, disciplinaSchema, orgaoSchema, provaSchema, slugificar } from "@app/validators";
import { refresh } from "next/cache";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Cadastros de apoio: disciplinas, assuntos, bancas, órgãos e provas.
// Toda ação confere o admin de novo: Server Actions aceitam POST direto.

const idSchema = z.uuid();
const PROFUNDIDADE_MAXIMA = 3; // assunto > subassunto > sub-subassunto

// --- Disciplinas -------------------------------------------------------------

export async function criarDisciplina(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = disciplinaSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  return gravar(
    async () => {
      await prisma.disciplina.create({ data: { nome: v.data.nome, slug: slugificar(v.data.nome) } });
      refresh();
      return { ok: true, mensagem: `Disciplina "${v.data.nome}" criada.` };
    },
    { duplicado: "Já existe uma disciplina com esse nome." },
    valores,
  );
}

export async function renomearDisciplina(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const id = idSchema.safeParse(valores.id);
  const v = disciplinaSchema.safeParse(valores);
  if (!id.success) return { ok: false, mensagem: "Disciplina inválida." };
  if (!v.success) return falhaDeValidacao(v.error, valores);
  return gravar(
    async () => {
      await prisma.disciplina.update({
        where: { id: id.data },
        data: { nome: v.data.nome, slug: slugificar(v.data.nome) },
      });
      refresh();
      return { ok: true };
    },
    { duplicado: "Já existe uma disciplina com esse nome." },
    valores,
  );
}

export async function apagarDisciplina(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Disciplina inválida." };
  const uso = await prisma.disciplina.findUnique({
    where: { id },
    select: { _count: { select: { assuntos: true, questoes: true } } },
  });
  if (!uso) return { ok: false, mensagem: "Esta disciplina não existe mais." };
  if (uso._count.questoes > 0) return { ok: false, mensagem: "Há questões nesta disciplina. Mova-as antes de apagar." };
  if (uso._count.assuntos > 0) return { ok: false, mensagem: "Apague os assuntos desta disciplina antes." };
  return gravar(async () => {
    await prisma.disciplina.delete({ where: { id } });
    refresh();
    return { ok: true };
  }, {});
}

// --- Assuntos ----------------------------------------------------------------

async function profundidade(assuntoId: string): Promise<number> {
  let nivel = 1;
  let atual = await prisma.assunto.findUnique({ where: { id: assuntoId }, select: { paiId: true } });
  while (atual?.paiId) {
    nivel++;
    atual = await prisma.assunto.findUnique({ where: { id: atual.paiId }, select: { paiId: true } });
  }
  return nivel;
}

export async function criarAssunto(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = assuntoSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const { nome, disciplinaId, paiId } = v.data;

  if (paiId) {
    // O pai precisa ser da mesma disciplina: o banco não sabe checar isso sozinho.
    const pai = await prisma.assunto.findUnique({ where: { id: paiId }, select: { disciplinaId: true } });
    if (!pai || pai.disciplinaId !== disciplinaId) return { ok: false, mensagem: "Assunto pai inválido." };
    if ((await profundidade(paiId)) >= PROFUNDIDADE_MAXIMA) {
      return { ok: false, mensagem: `Use no máximo ${PROFUNDIDADE_MAXIMA} níveis de assunto.` };
    }
  }
  return gravar(
    async () => {
      await prisma.assunto.create({ data: { nome, slug: slugificar(nome), disciplinaId, paiId: paiId ?? null } });
      refresh();
      return { ok: true, mensagem: `Assunto "${nome}" criado.` };
    },
    { duplicado: "Já existe um assunto com esse nome neste nível." },
    valores,
  );
}

export async function renomearAssunto(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const id = idSchema.safeParse(valores.id);
  const nome = assuntoSchema.shape.nome.safeParse(valores.nome);
  if (!id.success) return { ok: false, mensagem: "Assunto inválido." };
  if (!nome.success) return { ok: false, erros: { nome: nome.error.issues[0]?.message ?? "Nome inválido." }, valores };
  return gravar(
    async () => {
      await prisma.assunto.update({ where: { id: id.data }, data: { nome: nome.data, slug: slugificar(nome.data) } });
      refresh();
      return { ok: true };
    },
    { duplicado: "Já existe um assunto com esse nome neste nível." },
    valores,
  );
}

export async function apagarAssunto(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Assunto inválido." };
  const uso = await prisma.assunto.findUnique({
    where: { id },
    select: { _count: { select: { filhos: true, questoes: true } } },
  });
  if (!uso) return { ok: false, mensagem: "Este assunto não existe mais." };
  if (uso._count.filhos > 0) return { ok: false, mensagem: "Apague os subassuntos antes." };
  if (uso._count.questoes > 0) {
    return {
      ok: false,
      mensagem: `Há ${uso._count.questoes} questão(ões) neste assunto. Troque o assunto delas antes.`,
    };
  }
  return gravar(async () => {
    await prisma.assunto.delete({ where: { id } });
    refresh();
    return { ok: true };
  }, {});
}

// --- Bancas ------------------------------------------------------------------

export async function salvarBanca(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = bancaSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Banca inválida." };
  return gravar(
    async () => {
      if (id) await prisma.banca.update({ where: { id: id.data }, data: v.data });
      else await prisma.banca.create({ data: v.data });
      refresh();
      return { ok: true, mensagem: id ? "Banca atualizada." : `Banca ${v.data.sigla} criada.` };
    },
    { duplicado: "Já existe uma banca com essa sigla." },
    valores,
  );
}

export async function apagarBanca(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Banca inválida." };
  return gravar(
    async () => {
      await prisma.banca.delete({ where: { id } });
      refresh();
      return { ok: true };
    },
    { emUso: "Há provas desta banca. Apague as provas antes." },
  );
}

// --- Órgãos ------------------------------------------------------------------

export async function salvarOrgao(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = orgaoSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Órgão inválido." };
  const dados = { ...v.data, uf: v.data.uf ?? null };
  return gravar(
    async () => {
      if (id) await prisma.orgao.update({ where: { id: id.data }, data: dados });
      else await prisma.orgao.create({ data: dados });
      refresh();
      return { ok: true, mensagem: id ? "Órgão atualizado." : `Órgão ${dados.sigla} criado.` };
    },
    { duplicado: "Já existe um órgão com essa sigla nesta esfera e UF." },
    valores,
  );
}

export async function apagarOrgao(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Órgão inválido." };
  return gravar(
    async () => {
      await prisma.orgao.delete({ where: { id } });
      refresh();
      return { ok: true };
    },
    { emUso: "Há provas deste órgão. Apague as provas antes." },
  );
}

// --- Provas ------------------------------------------------------------------

export async function salvarProva(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
  const valores = lerFormulario(fd);
  const v = provaSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Prova inválida." };
  return gravar(
    async () => {
      if (id) await prisma.prova.update({ where: { id: id.data }, data: v.data });
      else await prisma.prova.create({ data: v.data });
      refresh();
      return { ok: true, mensagem: id ? "Prova atualizada." : "Prova criada." };
    },
    { duplicado: "Esta prova já está cadastrada (mesma banca, órgão, cargo e ano)." },
    valores,
  );
}

export async function apagarProva(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Prova inválida." };
  return gravar(
    async () => {
      await prisma.prova.delete({ where: { id } });
      refresh();
      return { ok: true };
    },
    { emUso: "Há questões desta prova. Elas precisam sair dela antes." },
  );
}
