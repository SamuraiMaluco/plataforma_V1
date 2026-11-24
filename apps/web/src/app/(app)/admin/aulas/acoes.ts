"use server";

import { prisma } from "@app/db";
import { aulaSchema } from "@app/validators";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { apagarArquivo } from "@/lib/arquivos";
import { exigirEquipeNaAcao } from "@/lib/sessao";

// Banco de aulas e curso de cada concurso. Toda ação confere o admin de novo:
// Server Actions aceitam POST direto. O PDF sobe por uma rota própria
// (api/admin/aulas/[id]/material), porque arquivo grande não cabe numa Server Action.

const idSchema = z.uuid();

// --- Aula --------------------------------------------------------------------

export async function salvarAula(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  const valores = lerFormulario(fd);
  const v = aulaSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Aula inválida." };

  const { titulo, descricao, disciplinaId, assuntoId, video, duracaoMinutos, status } = v.data;
  if (!(await prisma.disciplina.findUnique({ where: { id: disciplinaId }, select: { id: true } }))) {
    return { ok: false, erros: { disciplinaId: "Esta disciplina não existe mais." }, valores };
  }
  // O assunto precisa ser da disciplina escolhida.
  if (
    assuntoId &&
    !(await prisma.assunto.findFirst({ where: { id: assuntoId, disciplinaId }, select: { id: true } }))
  ) {
    return { ok: false, erros: { assuntoId: "Escolha um assunto desta disciplina." }, valores };
  }
  if (id) {
    // Aula num curso não muda de disciplina: sairia do edital do concurso sem ninguém ver.
    const atual = await prisma.aula.findUnique({
      where: { id: id.data },
      select: { disciplinaId: true, _count: { select: { cursos: true } } },
    });
    if (!atual) return { ok: false, mensagem: "Esta aula não existe mais.", valores };
    if (atual.disciplinaId !== disciplinaId && atual._count.cursos > 0) {
      return {
        ok: false,
        erros: { disciplinaId: "Esta aula está em cursos. Tire dos cursos antes de trocar a disciplina." },
        valores,
      };
    }
  }
  const dados = {
    titulo,
    descricao: descricao || null,
    disciplinaId,
    assuntoId: assuntoId ?? null,
    videoId: video,
    duracaoMinutos: duracaoMinutos ?? null,
    status,
  };

  return gravar(
    async () => {
      if (id) {
        await prisma.aula.update({ where: { id: id.data }, data: dados });
        refresh();
        return { ok: true, mensagem: "Aula salva." };
      }
      const nova = await prisma.aula.create({ data: { ...dados, autorId: usuario.id }, select: { id: true } });
      return { ok: true, id: nova.id, mensagem: "Aula criada." };
    },
    {},
    valores,
  );
}

export async function apagarAula(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Aula inválida." };
  const aula = await prisma.aula.findUnique({ where: { id }, select: { materialChave: true } });
  if (!aula) return { ok: false, mensagem: "Esta aula não existe mais." };
  const r = await gravar(
    async () => {
      await prisma.aula.delete({ where: { id } });
      return { ok: true };
    },
    { emUso: "Esta aula está em cursos. Tire dos cursos antes de apagar." },
  );
  if (!r.ok) return r;
  // Só depois de apagar a aula: se o banco recusar, o PDF continua lá.
  await apagarArquivo(aula.materialChave);
  redirect("/admin/aulas");
}

export async function removerMaterial(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Aula inválida." };
  const aula = await prisma.aula.findUnique({ where: { id }, select: { materialChave: true } });
  if (!aula?.materialChave) return { ok: false, mensagem: "Esta aula não tem material." };
  const r = await gravar(async () => {
    await prisma.aula.update({
      where: { id },
      data: { materialChave: null, materialNome: null, materialBytes: null },
    });
    refresh();
    return { ok: true, mensagem: "Material removido." };
  }, {});
  if (r.ok) await apagarArquivo(aula.materialChave);
  return r;
}

// Aulas dentro dos cursos (módulos, ordem, duplicar, tirar): ver admin/concursos/editor-acoes.ts.
