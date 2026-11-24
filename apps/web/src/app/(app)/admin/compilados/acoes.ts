"use server";

import { prisma, type TipoCompilado } from "@app/db";
import { refresh } from "next/cache";
import { z } from "zod";
import { gravar, type Resultado } from "@/lib/acao";
import { exigirEquipeNaAcao } from "@/lib/sessao";

// Compilados: só organização da equipe. Toda a equipe vê e mexe em todos
// (biblioteca compartilhada); o autor fica registrado como crédito.

const idSchema = z.uuid();
const tipoSchema = z.enum(["QUESTOES", "AULAS", "SIMULADOS"]);
const tituloSchema = z
  .string({ error: "Dê um nome ao compilado." })
  .trim()
  .min(2, "Dê um nome ao compilado.")
  .max(100, "O nome pode ter no máximo 100 caracteres.");
const MAX_COMPILADOS = 300;
const MAX_ITENS = 1000;

export async function criarCompilado(tipo: TipoCompilado, titulo: string, itemId?: string): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  const t = tituloSchema.safeParse(titulo);
  if (!tipoSchema.safeParse(tipo).success) return { ok: false, mensagem: "Tipo inválido." };
  if (!t.success) return { ok: false, mensagem: t.error.issues[0]?.message };
  if (itemId !== undefined && !idSchema.safeParse(itemId).success) return { ok: false, mensagem: "Item inválido." };
  if ((await prisma.compilado.count()) >= MAX_COMPILADOS) {
    return { ok: false, mensagem: `Limite de ${MAX_COMPILADOS} compilados. Apague algum que não usa mais.` };
  }
  return gravar(
    async () => {
      const novo = await prisma.compilado.create({
        data: {
          titulo: t.data,
          tipo,
          autorId: usuario.id,
          // Criado a partir de um item: ele já entra.
          ...(itemId
            ? tipo === "QUESTOES"
              ? { questoes: { create: { questaoId: itemId } } }
              : tipo === "AULAS"
                ? { aulas: { create: { aulaId: itemId } } }
                : { simulados: { create: { simuladoId: itemId } } }
            : {}),
        },
        select: { id: true },
      });
      refresh();
      return { ok: true, id: novo.id, mensagem: `Compilado "${t.data}" criado.` };
    },
    { emUso: "Este item não existe mais." },
  );
}

export async function renomearCompilado(id: string, titulo: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  const t = tituloSchema.safeParse(titulo);
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Compilado inválido." };
  if (!t.success) return { ok: false, mensagem: t.error.issues[0]?.message };
  return gravar(async () => {
    await prisma.compilado.update({ where: { id }, data: { titulo: t.data } });
    refresh();
    return { ok: true, mensagem: "Nome salvo." };
  }, {});
}

/** Apaga só o compilado: as questões, aulas e simulados continuam onde estão. */
export async function apagarCompilado(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Compilado inválido." };
  return gravar(async () => {
    await prisma.compilado.delete({ where: { id } });
    refresh();
    return { ok: true, mensagem: "Compilado apagado (os itens continuam no banco)." };
  }, {});
}

/** Põe ou tira um item do compilado (o tipo do compilado decide a tabela). */
export async function alternarNoCompilado(compiladoId: string, itemId: string, incluir: boolean): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(compiladoId).success || !idSchema.safeParse(itemId).success || typeof incluir !== "boolean") {
    return { ok: false, mensagem: "Item inválido." };
  }
  const c = await prisma.compilado.findUnique({
    where: { id: compiladoId },
    select: { tipo: true, titulo: true, _count: { select: { questoes: true, aulas: true, simulados: true } } },
  });
  if (!c) return { ok: false, mensagem: "Este compilado não existe mais." };
  const total = c._count.questoes + c._count.aulas + c._count.simulados;
  if (incluir && total >= MAX_ITENS) return { ok: false, mensagem: `Um compilado tem no máximo ${MAX_ITENS} itens.` };
  return gravar(
    async () => {
      await prisma.$transaction(async (tx) => {
        if (c.tipo === "QUESTOES") {
          const k = { compiladoId, questaoId: itemId };
          if (incluir) await tx.compiladoQuestao.upsert({ where: { compiladoId_questaoId: k }, create: k, update: {} });
          else await tx.compiladoQuestao.deleteMany({ where: k });
        } else if (c.tipo === "AULAS") {
          const k = { compiladoId, aulaId: itemId };
          if (incluir) await tx.compiladoAula.upsert({ where: { compiladoId_aulaId: k }, create: k, update: {} });
          else await tx.compiladoAula.deleteMany({ where: k });
        } else {
          const k = { compiladoId, simuladoId: itemId };
          if (incluir)
            await tx.compiladoSimulado.upsert({ where: { compiladoId_simuladoId: k }, create: k, update: {} });
          else await tx.compiladoSimulado.deleteMany({ where: k });
        }
        // Sobe para o topo da lista ("mexido por último").
        await tx.compilado.update({ where: { id: compiladoId }, data: { atualizadoEm: new Date() } });
      });
      refresh();
      return { ok: true, mensagem: incluir ? `Adicionado a "${c.titulo}".` : `Tirado de "${c.titulo}".` };
    },
    { emUso: "Este item não existe mais." },
  );
}
