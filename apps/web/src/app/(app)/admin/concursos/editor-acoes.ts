"use server";

import { prisma } from "@app/db";
import {
  aulaDoEditorSchema,
  conferirEstrutura,
  MAX_AULAS_CURSO,
  MAX_MODULOS_CURSO,
  tituloAulaSchema,
  tituloModuloSchema,
} from "@app/validators";
import { refresh } from "next/cache";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { apagarArquivo } from "@/lib/arquivos";
import { exigirEquipeNaAcao } from "@/lib/sessao";

// Editor do curso: módulos (divisões livres do curso) e as aulas dentro deles.
// Toda ação confere o admin de novo (Server Actions aceitam POST direto) e que
// o módulo/aula é DESTE curso: um id de outro curso nunca é alterado por aqui.
//
// Ordem: cursos_aulas.ordem é um índice corrido do curso inteiro (módulo 1 com
// 0, 1, 2…; módulo 2 continua dali), então ordenar só por ela já dá a ordem
// que o aluno vê.

const idSchema = z.uuid();
const ids = (...valores: unknown[]) => valores.every((v) => idSchema.safeParse(v).success);

type Transacao = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/** Módulos em 0, 1, 2… e aulas com a ordem corrida (módulos na ordem; sem módulo no fim). */
async function renumerarCurso(tx: Transacao, concursoId: string) {
  const modulos = await tx.modulo.findMany({
    where: { concursoId },
    orderBy: [{ ordem: "asc" }, { criadoEm: "asc" }],
    select: { id: true, ordem: true },
  });
  for (const [i, m] of modulos.entries()) {
    if (m.ordem !== i) await tx.modulo.update({ where: { id: m.id }, data: { ordem: i } });
  }
  const posicao = new Map(modulos.map((m, i) => [m.id, i]));
  const aulas = await tx.cursoAula.findMany({
    where: { concursoId },
    orderBy: { ordem: "asc" },
    select: { aulaId: true, moduloId: true, ordem: true },
  });
  const ordenadas = [...aulas].sort(
    (a, b) =>
      (a.moduloId ? (posicao.get(a.moduloId) ?? 9999) : 9999) - (b.moduloId ? (posicao.get(b.moduloId) ?? 9999) : 9999),
  );
  for (const [i, a] of ordenadas.entries()) {
    if (a.ordem !== i) {
      await tx.cursoAula.update({
        where: { concursoId_aulaId: { concursoId, aulaId: a.aulaId } },
        data: { ordem: i },
      });
    }
  }
}

/** Próxima posição no fim do módulo (antes de renumerar). */
async function fimDoModulo(tx: Transacao, concursoId: string, moduloId: string) {
  const ultima = await tx.cursoAula.aggregate({ where: { concursoId, moduloId }, _max: { ordem: true } });
  if (ultima._max.ordem !== null) return ultima._max.ordem;
  // Módulo vazio: logo depois da última aula dos módulos anteriores.
  const modulo = await tx.modulo.findUniqueOrThrow({ where: { id: moduloId }, select: { ordem: true } });
  const antes = await tx.cursoAula.aggregate({
    where: { concursoId, modulo: { ordem: { lt: modulo.ordem } } },
    _max: { ordem: true },
  });
  return antes._max.ordem ?? -1;
}

/** Abre espaço logo depois de `depoisDe` e devolve a posição livre. */
async function abrirEspaco(tx: Transacao, concursoId: string, depoisDe: number) {
  const seguintes = await tx.cursoAula.findMany({
    where: { concursoId, ordem: { gt: depoisDe } },
    orderBy: { ordem: "desc" },
    select: { aulaId: true, ordem: true },
  });
  for (const a of seguintes) {
    await tx.cursoAula.update({
      where: { concursoId_aulaId: { concursoId, aulaId: a.aulaId } },
      data: { ordem: a.ordem + 1 },
    });
  }
  return depoisDe + 1;
}

/** A matéria da aula entra no curso se ainda não estiver (é ela que libera as questões). */
async function garantirMateria(tx: Transacao, concursoId: string, disciplinaId: string) {
  const ja = await tx.concursoDisciplina.findUnique({
    where: { concursoId_disciplinaId: { concursoId, disciplinaId } },
    select: { ordem: true },
  });
  if (ja) return false;
  const ultima = await tx.concursoDisciplina.aggregate({ where: { concursoId }, _max: { ordem: true } });
  await tx.concursoDisciplina.create({
    data: { concursoId, disciplinaId, ordem: (ultima._max.ordem ?? -1) + 1 },
  });
  return true;
}

// --- Módulos -----------------------------------------------------------------

export async function criarModulo(concursoId: string, titulo: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId)) return { ok: false, mensagem: "Curso inválido." };
  const t = tituloModuloSchema.safeParse(titulo);
  if (!t.success) return { ok: false, erros: { titulo: t.error.issues[0]?.message ?? "Nome inválido." } };
  const curso = await prisma.concurso.findUnique({
    where: { id: concursoId },
    select: { _count: { select: { modulos: true } } },
  });
  if (!curso) return { ok: false, mensagem: "Curso não encontrado." };
  if (curso._count.modulos >= MAX_MODULOS_CURSO) {
    return { ok: false, mensagem: `Um curso tem no máximo ${MAX_MODULOS_CURSO} módulos.` };
  }
  return gravar(async () => {
    const novo = await prisma.$transaction(async (tx) => {
      const ultimo = await tx.modulo.aggregate({ where: { concursoId }, _max: { ordem: true } });
      return tx.modulo.create({
        data: { concursoId, titulo: t.data, ordem: (ultimo._max.ordem ?? -1) + 1 },
        select: { id: true },
      });
    });
    refresh();
    return { ok: true, id: novo.id, mensagem: `Módulo "${t.data}" criado.` };
  }, {});
}

export async function renomearModulo(concursoId: string, moduloId: string, titulo: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, moduloId)) return { ok: false, mensagem: "Módulo inválido." };
  const t = tituloModuloSchema.safeParse(titulo);
  if (!t.success) return { ok: false, mensagem: t.error.issues[0]?.message ?? "Nome inválido." };
  return gravar(async () => {
    // O where com o curso garante que o módulo é deste curso (senão: P2025).
    await prisma.modulo.update({ where: { id: moduloId, concursoId }, data: { titulo: t.data } });
    refresh();
    return { ok: true, mensagem: "Nome do módulo salvo." };
  }, {});
}

/**
 * Apaga o módulo. As aulas dele saem do curso (continuam no banco de aulas) e
 * os materiais dele passam a ser do curso inteiro (nenhum arquivo é apagado).
 */
export async function apagarModulo(concursoId: string, moduloId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, moduloId)) return { ok: false, mensagem: "Módulo inválido." };
  const m = await prisma.modulo.findUnique({
    where: { id: moduloId, concursoId },
    select: { titulo: true, _count: { select: { aulas: true, materiais: true } } },
  });
  if (!m) return { ok: false, mensagem: "Este módulo não existe mais. Recarregue a página." };
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.cursoAula.deleteMany({ where: { concursoId, moduloId } });
      await tx.material.updateMany({ where: { concursoId, moduloId }, data: { moduloId: null } });
      await tx.modulo.delete({ where: { id: moduloId } });
      await renumerarCurso(tx, concursoId);
    });
    refresh();
    const partes = [
      m._count.aulas ? "as aulas continuam no banco de aulas" : null,
      m._count.materiais ? "os materiais passaram para o curso inteiro" : null,
    ].filter(Boolean);
    return { ok: true, mensagem: `Módulo "${m.titulo}" apagado${partes.length ? ` (${partes.join("; ")})` : ""}.` };
  }, {});
}

/** Nova ordem de módulos e aulas, como ficou na tela depois de arrastar. */
export async function salvarEstrutura(concursoId: string, estrutura: unknown): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId)) return { ok: false, mensagem: "Curso inválido." };
  const [modulos, aulas] = await Promise.all([
    prisma.modulo.findMany({ where: { concursoId }, select: { id: true } }),
    prisma.cursoAula.findMany({ where: { concursoId }, select: { aulaId: true, moduloId: true } }),
  ]);
  const c = conferirEstrutura(estrutura, {
    modulos: modulos.map((m) => m.id),
    aulas: aulas.filter((a) => a.moduloId).map((a) => a.aulaId),
    soltas: aulas.filter((a) => !a.moduloId).map((a) => a.aulaId),
  });
  if (!c.ok) return { ok: false, mensagem: c.erro };
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      let posicao = 0;
      for (const [i, m] of c.estrutura.entries()) {
        await tx.modulo.update({ where: { id: m.moduloId, concursoId }, data: { ordem: i } });
        for (const aulaId of m.aulaIds) {
          await tx.cursoAula.update({
            where: { concursoId_aulaId: { concursoId, aulaId } },
            data: { moduloId: m.moduloId, ordem: posicao },
          });
          posicao += 1;
        }
      }
      // Aulas antigas sem módulo ficam no fim.
      await renumerarCurso(tx, concursoId);
    });
    refresh();
    return { ok: true, mensagem: "Ordem salva." };
  }, {});
}

// --- Aulas -------------------------------------------------------------------

/**
 * Cria a aula dentro de um módulo, ou salva uma aula do curso. A aula fica
 * "pronta" (publicada) só com vídeo; sem ele, fica incompleta (rascunho) e o
 * aluno não vê.
 */
export async function salvarAulaDoCurso(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  const valores = lerFormulario(fd);
  const concursoId = valores.concursoId ?? "";
  const moduloId = valores.moduloId ?? "";
  const aulaId = valores.aulaId;
  if (!ids(concursoId) || (aulaId ? !ids(aulaId) : !ids(moduloId))) {
    return { ok: false, mensagem: "Aula inválida. Recarregue a página.", valores };
  }
  const v = aulaDoEditorSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const { titulo, descricao, disciplinaId, assuntoId, video, duracaoMinutos, pronta } = v.data;

  if (!(await prisma.disciplina.findUnique({ where: { id: disciplinaId }, select: { id: true } }))) {
    return { ok: false, erros: { disciplinaId: "Esta matéria não existe mais." }, valores };
  }
  if (
    assuntoId &&
    !(await prisma.assunto.findFirst({ where: { id: assuntoId, disciplinaId }, select: { id: true } }))
  ) {
    return { ok: false, erros: { assuntoId: "Escolha um assunto desta matéria." }, valores };
  }
  const dados = {
    titulo,
    descricao: descricao || null,
    disciplinaId,
    assuntoId: assuntoId ?? null,
    videoId: video,
    duracaoMinutos: duracaoMinutos ?? null,
    status: pronta ? ("PUBLICADO" as const) : ("RASCUNHO" as const),
  };
  const aviso = (novaMateria: boolean) => (novaMateria ? " A matéria dela entrou no curso." : "");

  if (aulaId) {
    const atual = await prisma.cursoAula.findUnique({
      where: { concursoId_aulaId: { concursoId, aulaId } },
      select: { aula: { select: { disciplinaId: true, _count: { select: { cursos: true } } } } },
    });
    if (!atual) return { ok: false, mensagem: "Esta aula não está mais no curso. Recarregue a página.", valores };
    // Em outro curso também: trocar a matéria mexeria naquele curso sem ninguém ver.
    if (atual.aula.disciplinaId !== disciplinaId && atual.aula._count.cursos > 1) {
      return {
        ok: false,
        erros: { disciplinaId: "Esta aula também está em outros cursos: a matéria dela não pode mudar aqui." },
        valores,
      };
    }
    return gravar(
      async () => {
        const nova = await prisma.$transaction(async (tx) => {
          await tx.aula.update({ where: { id: aulaId }, data: dados });
          return garantirMateria(tx, concursoId, disciplinaId);
        });
        refresh();
        return { ok: true, id: aulaId, mensagem: `Aula salva.${aviso(nova)}` };
      },
      {},
      valores,
    );
  }

  const curso = await prisma.concurso.findUnique({
    where: { id: concursoId },
    select: { _count: { select: { aulas: true } }, modulos: { where: { id: moduloId }, select: { id: true } } },
  });
  if (!curso?.modulos.length) return { ok: false, mensagem: "Este módulo não existe mais. Recarregue a página." };
  if (curso._count.aulas >= MAX_AULAS_CURSO) {
    return { ok: false, mensagem: `Um curso tem no máximo ${MAX_AULAS_CURSO} aulas.`, valores };
  }
  return gravar(
    async () => {
      const r = await prisma.$transaction(async (tx) => {
        const aula = await tx.aula.create({ data: { ...dados, autorId: usuario.id }, select: { id: true } });
        const ordem = await abrirEspaco(tx, concursoId, await fimDoModulo(tx, concursoId, moduloId));
        await tx.cursoAula.create({ data: { concursoId, aulaId: aula.id, moduloId, ordem } });
        return { id: aula.id, nova: await garantirMateria(tx, concursoId, disciplinaId) };
      });
      refresh();
      return { ok: true, id: r.id, mensagem: `Aula "${titulo}" adicionada.${aviso(r.nova)}` };
    },
    {},
    valores,
  );
}

export async function renomearAula(concursoId: string, aulaId: string, titulo: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, aulaId)) return { ok: false, mensagem: "Aula inválida." };
  const t = tituloAulaSchema.safeParse(titulo);
  if (!t.success) return { ok: false, mensagem: t.error.issues[0]?.message ?? "Título inválido." };
  const noCurso = await prisma.cursoAula.findUnique({
    where: { concursoId_aulaId: { concursoId, aulaId } },
    select: { aulaId: true },
  });
  if (!noCurso) return { ok: false, mensagem: "Esta aula não está mais no curso. Recarregue a página." };
  return gravar(async () => {
    await prisma.aula.update({ where: { id: aulaId }, data: { titulo: t.data } });
    refresh();
    return { ok: true, mensagem: "Título salvo." };
  }, {});
}

/** Cópia da aula logo abaixo dela, como rascunho (mesmo vídeo e matéria; o PDF não vem junto). */
export async function duplicarAula(concursoId: string, aulaId: string): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  if (!ids(concursoId, aulaId)) return { ok: false, mensagem: "Aula inválida." };
  const [item, total] = await Promise.all([
    prisma.cursoAula.findUnique({
      where: { concursoId_aulaId: { concursoId, aulaId } },
      select: {
        ordem: true,
        moduloId: true,
        aula: {
          select: {
            titulo: true,
            descricao: true,
            disciplinaId: true,
            assuntoId: true,
            videoId: true,
            duracaoMinutos: true,
          },
        },
      },
    }),
    prisma.cursoAula.count({ where: { concursoId } }),
  ]);
  if (!item) return { ok: false, mensagem: "Esta aula não está mais no curso. Recarregue a página." };
  if (total >= MAX_AULAS_CURSO) return { ok: false, mensagem: `Um curso tem no máximo ${MAX_AULAS_CURSO} aulas.` };
  const sufixo = " (cópia)";
  const titulo = `${item.aula.titulo.slice(0, 160 - sufixo.length)}${sufixo}`;
  return gravar(async () => {
    const nova = await prisma.$transaction(async (tx) => {
      const aula = await tx.aula.create({
        data: { ...item.aula, titulo, status: "RASCUNHO", autorId: usuario.id },
        select: { id: true },
      });
      const ordem = await abrirEspaco(tx, concursoId, item.ordem);
      await tx.cursoAula.create({ data: { concursoId, aulaId: aula.id, moduloId: item.moduloId, ordem } });
      return aula;
    });
    refresh();
    return { ok: true, id: nova.id, mensagem: "Aula duplicada (como incompleta, logo abaixo)." };
  }, {});
}

/**
 * Tira a aula do curso. Se ela não está em nenhum outro curso e nunca foi
 * assistida, é apagada de vez (com o PDF); senão continua no banco de aulas.
 */
export async function excluirAulaDoCurso(concursoId: string, aulaId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, aulaId)) return { ok: false, mensagem: "Aula inválida." };
  const item = await prisma.cursoAula.findUnique({
    where: { concursoId_aulaId: { concursoId, aulaId } },
    select: {
      aula: { select: { materialChave: true, _count: { select: { cursos: true, assistidas: true } } } },
    },
  });
  if (!item) return { ok: false, mensagem: "Esta aula não está mais no curso. Recarregue a página." };
  const apagarDeVez = item.aula._count.cursos === 1 && item.aula._count.assistidas === 0;
  const r = await gravar(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.cursoAula.delete({ where: { concursoId_aulaId: { concursoId, aulaId } } });
      if (apagarDeVez) await tx.aula.delete({ where: { id: aulaId } });
      await renumerarCurso(tx, concursoId);
    });
    refresh();
    return {
      ok: true,
      mensagem: apagarDeVez ? "Aula excluída." : "Aula tirada do curso (ela continua no banco de aulas).",
    };
  }, {});
  // O arquivo só sai do disco depois que o banco confirmou.
  if (r.ok && apagarDeVez) await apagarArquivo(item.aula.materialChave);
  return r;
}

/** Aulas do banco que ainda não estão neste curso (para "usar uma aula que já existe"). */
export async function buscarAulasDoBanco(
  concursoId: string,
  termo: string,
): Promise<{ id: string; titulo: string; disciplina: string; pronta: boolean }[]> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId)) return [];
  const busca = String(termo ?? "")
    .trim()
    .slice(0, 100);
  const aulas = await prisma.aula.findMany({
    where: {
      cursos: { none: { concursoId } },
      ...(busca ? { titulo: { contains: busca, mode: "insensitive" as const } } : {}),
    },
    orderBy: { atualizadaEm: "desc" },
    take: 15,
    select: { id: true, titulo: true, status: true, videoId: true, disciplina: { select: { nome: true } } },
  });
  return aulas.map((a) => ({
    id: a.id,
    titulo: a.titulo,
    disciplina: a.disciplina.nome,
    pronta: a.status === "PUBLICADO" && a.videoId !== "",
  }));
}

export async function adicionarAulaExistente(concursoId: string, moduloId: string, aulaId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, moduloId, aulaId)) return { ok: false, mensagem: "Aula inválida." };
  const [modulo, aula, total] = await Promise.all([
    prisma.modulo.findUnique({ where: { id: moduloId, concursoId }, select: { id: true } }),
    prisma.aula.findUnique({ where: { id: aulaId }, select: { titulo: true, disciplinaId: true } }),
    prisma.cursoAula.count({ where: { concursoId } }),
  ]);
  if (!modulo) return { ok: false, mensagem: "Este módulo não existe mais. Recarregue a página." };
  if (!aula) return { ok: false, mensagem: "Esta aula não existe mais." };
  if (total >= MAX_AULAS_CURSO) return { ok: false, mensagem: `Um curso tem no máximo ${MAX_AULAS_CURSO} aulas.` };
  return gravar(
    async () => {
      const nova = await prisma.$transaction(async (tx) => {
        const ordem = await abrirEspaco(tx, concursoId, await fimDoModulo(tx, concursoId, moduloId));
        await tx.cursoAula.create({ data: { concursoId, aulaId, moduloId, ordem } });
        return garantirMateria(tx, concursoId, aula.disciplinaId);
      });
      refresh();
      return {
        ok: true,
        mensagem: `"${aula.titulo}" entrou no módulo.${nova ? " A matéria dela entrou no curso." : ""}`,
      };
    },
    { duplicado: "Esta aula já está no curso." },
  );
}

// --- Materiais e publicação ---------------------------------------------------

/** Troca o lugar do material: curso inteiro (vazio) ou um módulo deste curso. */
export async function mudarLugarDoMaterial(
  concursoId: string,
  materialId: string,
  moduloId: string | null,
): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId, materialId) || (moduloId !== null && !ids(moduloId))) {
    return { ok: false, mensagem: "Material inválido." };
  }
  if (moduloId && !(await prisma.modulo.findUnique({ where: { id: moduloId, concursoId }, select: { id: true } }))) {
    return { ok: false, mensagem: "Este módulo não existe mais. Recarregue a página." };
  }
  return gravar(async () => {
    await prisma.material.update({ where: { id: materialId, concursoId }, data: { moduloId } });
    refresh();
    return { ok: true, mensagem: moduloId ? "Material movido para o módulo." : "Material agora é do curso inteiro." };
  }, {});
}

export async function publicarCurso(concursoId: string, publicar: boolean): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!ids(concursoId) || typeof publicar !== "boolean") return { ok: false, mensagem: "Curso inválido." };
  return gravar(async () => {
    await prisma.concurso.update({
      where: { id: concursoId },
      data: { status: publicar ? "PUBLICADO" : "RASCUNHO" },
    });
    refresh();
    return {
      ok: true,
      mensagem: publicar
        ? "Curso publicado: quem tem o curso já vê as aulas prontas."
        : "Curso voltou para rascunho: os alunos deixam de vê-lo.",
    };
  }, {});
}
