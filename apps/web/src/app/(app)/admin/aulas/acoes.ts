"use server";

import { prisma } from "@app/db";
import { aulaSchema, MAX_AULAS_CURSO } from "@app/validators";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { apagarArquivo } from "@/lib/arquivos";
import { exigirAdminNaAcao } from "@/lib/sessao";

// Banco de aulas e curso de cada concurso. Toda ação confere o admin de novo:
// Server Actions aceitam POST direto. O PDF sobe por uma rota própria
// (api/admin/aulas/[id]/material), porque arquivo grande não cabe numa Server Action.

const idSchema = z.uuid();

// --- Aula --------------------------------------------------------------------

export async function salvarAula(_: Resultado | null, fd: FormData): Promise<Resultado> {
  await exigirAdminNaAcao();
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
      const nova = await prisma.aula.create({ data: dados, select: { id: true } });
      return { ok: true, id: nova.id, mensagem: "Aula criada." };
    },
    {},
    valores,
  );
}

export async function apagarAula(id: string): Promise<Resultado> {
  await exigirAdminNaAcao();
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
  await exigirAdminNaAcao();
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

// --- Curso do concurso -------------------------------------------------------

type Transacao = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Coloca as aulas em 0, 1, 2… na ordem atual. Chamado depois de tirar alguma. */
async function renumerar(tx: Transacao, concursoId: string) {
  const itens = await tx.cursoAula.findMany({
    where: { concursoId },
    orderBy: { ordem: "asc" },
    select: { aulaId: true, ordem: true },
  });
  for (const [i, item] of itens.entries()) {
    if (item.ordem !== i) {
      await tx.cursoAula.update({
        where: { concursoId_aulaId: { concursoId, aulaId: item.aulaId } },
        data: { ordem: i },
      });
    }
  }
}

export async function adicionarAulaAoCurso(concursoId: string, aulaId: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(concursoId).success || !idSchema.safeParse(aulaId).success) {
    return { ok: false, mensagem: "Aula inválida." };
  }
  const [concurso, aula] = await Promise.all([
    prisma.concurso.findUnique({
      where: { id: concursoId },
      select: { disciplinas: { select: { disciplinaId: true } }, _count: { select: { aulas: true } } },
    }),
    prisma.aula.findUnique({ where: { id: aulaId }, select: { status: true, disciplinaId: true } }),
  ]);
  if (!concurso) return { ok: false, mensagem: "Concurso não encontrado." };
  if (!aula) return { ok: false, mensagem: "Esta aula não existe mais." };
  // Só entra no curso o que o aluno pode ver, e só das matérias do edital.
  if (aula.status !== "PUBLICADO") return { ok: false, mensagem: "Só aulas publicadas entram no curso." };
  if (!concurso.disciplinas.some((d) => d.disciplinaId === aula.disciplinaId)) {
    return { ok: false, mensagem: "A disciplina desta aula não está no edital do concurso." };
  }
  if (concurso._count.aulas >= MAX_AULAS_CURSO) {
    return { ok: false, mensagem: `Um curso tem no máximo ${MAX_AULAS_CURSO} aulas.` };
  }
  return gravar(
    async () => {
      await prisma.$transaction(async (tx) => {
        const ultima = await tx.cursoAula.aggregate({ where: { concursoId }, _max: { ordem: true } });
        await tx.cursoAula.create({ data: { concursoId, aulaId, ordem: (ultima._max.ordem ?? -1) + 1 } });
      });
      refresh();
      return { ok: true };
    },
    { duplicado: "Esta aula já está no curso." },
  );
}

export async function removerAulaDoCurso(concursoId: string, aulaId: string): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(concursoId).success || !idSchema.safeParse(aulaId).success) {
    return { ok: false, mensagem: "Aula inválida." };
  }
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.cursoAula.delete({ where: { concursoId_aulaId: { concursoId, aulaId } } });
      await renumerar(tx, concursoId);
    });
    refresh();
    return { ok: true };
  }, {});
}

/**
 * Troca a aula de lugar com a vizinha de cima (-1) ou de baixo (+1) da MESMA
 * disciplina: o aluno vê o curso agrupado por disciplina, na ordem do edital.
 */
export async function moverAulaNoCurso(concursoId: string, aulaId: string, direcao: -1 | 1): Promise<Resultado> {
  await exigirAdminNaAcao();
  if (!idSchema.safeParse(concursoId).success || !idSchema.safeParse(aulaId).success) {
    return { ok: false, mensagem: "Aula inválida." };
  }
  if (direcao !== -1 && direcao !== 1) return { ok: false, mensagem: "Direção inválida." };
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      const atual = await tx.cursoAula.findUnique({
        where: { concursoId_aulaId: { concursoId, aulaId } },
        select: { ordem: true, aula: { select: { disciplinaId: true } } },
      });
      if (!atual) return;
      const vizinha = await tx.cursoAula.findFirst({
        where: {
          concursoId,
          aula: { disciplinaId: atual.aula.disciplinaId },
          ordem: direcao === -1 ? { lt: atual.ordem } : { gt: atual.ordem },
        },
        orderBy: { ordem: direcao === -1 ? "desc" : "asc" },
        select: { aulaId: true, ordem: true },
      });
      if (!vizinha) return;
      await tx.cursoAula.update({
        where: { concursoId_aulaId: { concursoId, aulaId } },
        data: { ordem: vizinha.ordem },
      });
      await tx.cursoAula.update({
        where: { concursoId_aulaId: { concursoId, aulaId: vizinha.aulaId } },
        data: { ordem: atual.ordem },
      });
    });
    refresh();
    return { ok: true };
  }, {});
}
