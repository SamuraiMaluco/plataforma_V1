"use server";

import { randomInt } from "node:crypto";
import { prisma } from "@app/db";
import {
  concursoSchema,
  embaralharCom,
  embaralharDentroDasDisciplinas,
  errosPorCampo,
  MAX_QUESTOES_SIMULADO,
  organizarPorDisciplina,
  regraSimuladoSchema,
  simuladoSchema,
  slugificar,
} from "@app/validators";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { falhaDeValidacao, gravar, lerFormulario, type Resultado } from "@/lib/acao";
import { exigirEquipeNaAcao } from "@/lib/sessao";

// Concursos e simulados. Toda ação confere o admin de novo: Server Actions aceitam POST direto.

const idSchema = z.uuid();

// --- Concurso ----------------------------------------------------------------

export async function salvarConcurso(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  const valores = lerFormulario(fd);
  // Checkbox: vários valores com o mesmo nome, na ordem da tela.
  const disciplinaIds = fd.getAll("disciplinaIds").filter((v): v is string => typeof v === "string");
  valores.disciplinaIds = disciplinaIds.join(",");
  const v = concursoSchema.safeParse({ ...valores, disciplinaIds });
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Concurso inválido." };

  const { nome, descricao, status, disciplinaIds: ids, preco, acessoMeses } = v.data;
  const existentes = await prisma.disciplina.count({ where: { id: { in: ids } } });
  if (existentes !== ids.length)
    return { ok: false, erros: { disciplinaIds: "Alguma disciplina não existe mais." }, valores };
  const disciplinas = ids.map((disciplinaId, ordem) => ({ disciplinaId, ordem }));
  const dados = {
    nome,
    slug: slugificar(nome),
    descricao: descricao || null,
    // O editor publica por um botão próprio: sem o campo na tela, o status não muda.
    ...(valores.status || !id ? { status } : {}),
    // Mudar o preço não mexe em pedido já feito (o pedido guarda o valor dele).
    precoCentavos: preco ?? null,
    acessoMeses: acessoMeses ?? null,
  };

  return gravar(
    async () => {
      if (id) {
        await prisma.$transaction([
          prisma.concursoDisciplina.deleteMany({ where: { concursoId: id.data } }),
          prisma.concurso.update({ where: { id: id.data }, data: { ...dados, disciplinas: { create: disciplinas } } }),
        ]);
        refresh();
        return { ok: true, mensagem: "Curso atualizado." };
      }
      const novo = await prisma.concurso.create({
        // Quem cria fica como autor (crédito para o aluno; o admin pode trocar).
        data: { ...dados, autorId: usuario.id, disciplinas: { create: disciplinas } },
        select: { id: true },
      });
      refresh();
      return { ok: true, id: novo.id, mensagem: `Curso "${nome}" criado.` };
    },
    { duplicado: "Já existe um curso com esse nome." },
    valores,
  );
}

export async function apagarConcurso(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Concurso inválido." };
  const r = await gravar(
    async () => {
      await prisma.concurso.delete({ where: { id } });
      return { ok: true };
    },
    { emUso: "Este curso tem simulados, materiais ou alunos. Ele pode voltar a rascunho, mas não ser apagado." },
  );
  // Fora do gravar: o redirect funciona lançando um erro, que o gravar engoliria.
  if (r.ok) redirect("/admin/concursos");
  return r;
}

// --- Simulado ----------------------------------------------------------------

export async function salvarSimulado(_: Resultado | null, fd: FormData): Promise<Resultado> {
  const usuario = await exigirEquipeNaAcao();
  const valores = lerFormulario(fd);
  const v = simuladoSchema.safeParse(valores);
  if (!v.success) return falhaDeValidacao(v.error, valores);
  const id = valores.id ? idSchema.safeParse(valores.id) : null;
  if (id && !id.success) return { ok: false, mensagem: "Simulado inválido." };
  const dados = {
    titulo: v.data.titulo,
    descricao: v.data.descricao || null,
    tempoMinutos: v.data.tempoMinutos ?? null,
    ordemAluno: v.data.ordemAluno,
  };
  return gravar(
    async () => {
      if (id) {
        // O concurso de um simulado não muda: o where garante que o id é deste concurso.
        await prisma.simulado.update({ where: { id: id.data, concursoId: v.data.concursoId }, data: dados });
        refresh();
        return { ok: true, mensagem: "Simulado atualizado." };
      }
      const novo = await prisma.simulado.create({
        data: { ...dados, concursoId: v.data.concursoId, autorId: usuario.id },
        select: { id: true },
      });
      refresh();
      return { ok: true, id: novo.id, mensagem: `Simulado "${dados.titulo}" criado.` };
    },
    { duplicado: "Já existe um simulado com esse título neste concurso.", emUso: "Concurso não encontrado." },
    valores,
  );
}

/** Como questão: só rascunho pode ser apagado. Publicado volta a rascunho antes. */
export async function apagarSimulado(id: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Simulado inválido." };
  const s = await prisma.simulado.findUnique({ where: { id }, select: { status: true, concursoId: true } });
  if (!s) return { ok: false, mensagem: "Este simulado não existe mais." };
  if (s.status !== "RASCUNHO") return { ok: false, mensagem: "Volte o simulado para rascunho antes de apagar." };
  const r = await gravar(
    async () => {
      await prisma.simulado.delete({ where: { id } });
      return { ok: true };
    },
    { emUso: "Alunos já fizeram este simulado. Ele fica em rascunho, mas não pode ser apagado." },
  );
  if (r.ok) redirect(`/admin/concursos/${s.concursoId}`);
  return r;
}

export async function publicarSimulado(id: string, publicar: boolean): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(id).success) return { ok: false, mensagem: "Simulado inválido." };
  if (publicar) {
    const [total, foraDoAr] = await Promise.all([
      prisma.simuladoQuestao.count({ where: { simuladoId: id } }),
      prisma.simuladoQuestao.count({ where: { simuladoId: id, questao: { status: { not: "PUBLICADA" } } } }),
    ]);
    if (total === 0) return { ok: false, mensagem: "Adicione pelo menos uma questão antes de publicar." };
    if (foraDoAr > 0) {
      return {
        ok: false,
        mensagem: `${foraDoAr} ${foraDoAr === 1 ? "questão não está publicada" : "questões não estão publicadas"}. Tire do simulado ou publique antes.`,
      };
    }
  }
  return gravar(async () => {
    await prisma.simulado.update({ where: { id }, data: { status: publicar ? "PUBLICADO" : "RASCUNHO" } });
    refresh();
    return { ok: true, mensagem: publicar ? "Simulado publicado." : "Simulado voltou para rascunho." };
  }, {});
}

// --- Questões do simulado ----------------------------------------------------

async function lerSimulado(id: string) {
  if (!idSchema.safeParse(id).success) return null;
  return prisma.simulado.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      concurso: { select: { disciplinas: { select: { disciplinaId: true } } } },
      _count: { select: { questoes: true } },
    },
  });
}

/** Coloca as questões em 0, 1, 2… na ordem atual. Chamado depois de tirar alguma. */
async function renumerar(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], simuladoId: string) {
  const itens = await tx.simuladoQuestao.findMany({
    where: { simuladoId },
    orderBy: { ordem: "asc" },
    select: { questaoId: true, ordem: true },
  });
  for (const [i, item] of itens.entries()) {
    if (item.ordem !== i) {
      await tx.simuladoQuestao.update({
        where: { simuladoId_questaoId: { simuladoId, questaoId: item.questaoId } },
        data: { ordem: i },
      });
    }
  }
}

export async function adicionarQuestao(simuladoId: string, questaoId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  const s = await lerSimulado(simuladoId);
  if (!s) return { ok: false, mensagem: "Simulado não encontrado." };
  if (!idSchema.safeParse(questaoId).success) return { ok: false, mensagem: "Questão inválida." };
  if (s._count.questoes >= MAX_QUESTOES_SIMULADO) {
    return { ok: false, mensagem: `Um simulado tem no máximo ${MAX_QUESTOES_SIMULADO} questões.` };
  }
  const q = await prisma.questao.findUnique({ where: { id: questaoId }, select: { status: true } });
  if (!q) return { ok: false, mensagem: "Esta questão não existe mais." };
  // Só entra em simulado o que o aluno pode ver.
  if (q.status !== "PUBLICADA") return { ok: false, mensagem: "Só questões publicadas entram em simulado." };

  return gravar(
    async () => {
      await prisma.$transaction(async (tx) => {
        const ultima = await tx.simuladoQuestao.aggregate({ where: { simuladoId }, _max: { ordem: true } });
        await tx.simuladoQuestao.create({
          data: { simuladoId, questaoId, ordem: (ultima._max.ordem ?? -1) + 1 },
        });
      });
      refresh();
      return { ok: true };
    },
    { duplicado: "Esta questão já está no simulado." },
  );
}

/**
 * Põe no simulado as questões de um compilado (só as publicadas que ainda não
 * estão nele), na ordem em que entraram no compilado, até o limite.
 */
export async function adicionarCompiladoAoSimulado(simuladoId: string, compiladoId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  const s = await lerSimulado(simuladoId);
  if (!s) return { ok: false, mensagem: "Simulado não encontrado." };
  if (!idSchema.safeParse(compiladoId).success) return { ok: false, mensagem: "Compilado inválido." };
  const c = await prisma.compilado.findUnique({
    where: { id: compiladoId },
    select: {
      tipo: true,
      titulo: true,
      questoes: { orderBy: { adicionadoEm: "asc" }, select: { questao: { select: { id: true, status: true } } } },
    },
  });
  if (c?.tipo !== "QUESTOES") return { ok: false, mensagem: "Este compilado não existe mais." };
  const ja = new Set(
    (await prisma.simuladoQuestao.findMany({ where: { simuladoId }, select: { questaoId: true } })).map(
      (q) => q.questaoId,
    ),
  );
  const publicadas = c.questoes.map((x) => x.questao).filter((q) => q.status === "PUBLICADA");
  const novas = publicadas.filter((q) => !ja.has(q.id));
  const cabem = Math.max(0, MAX_QUESTOES_SIMULADO - s._count.questoes);
  const entram = novas.slice(0, cabem);
  if (entram.length === 0) {
    return {
      ok: false,
      mensagem:
        cabem === 0
          ? `O simulado já tem o máximo de ${MAX_QUESTOES_SIMULADO} questões.`
          : "Nenhuma questão nova: as publicadas deste compilado já estão no simulado.",
    };
  }
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      const ultima = await tx.simuladoQuestao.aggregate({ where: { simuladoId }, _max: { ordem: true } });
      const inicio = (ultima._max.ordem ?? -1) + 1;
      await tx.simuladoQuestao.createMany({
        data: entram.map((q, i) => ({ simuladoId, questaoId: q.id, ordem: inicio + i })),
        skipDuplicates: true,
      });
    });
    refresh();
    const fora = [
      c.questoes.length - publicadas.length ? `${c.questoes.length - publicadas.length} não publicadas` : null,
      publicadas.length - novas.length ? `${publicadas.length - novas.length} já estavam` : null,
      novas.length - entram.length ? `${novas.length - entram.length} passariam do limite` : null,
    ].filter(Boolean);
    return {
      ok: true,
      mensagem: `${entram.length} ${entram.length === 1 ? "questão adicionada" : "questões adicionadas"} de "${c.titulo}"${fora.length ? ` (ficaram de fora: ${fora.join(", ")})` : ""}.`,
    };
  }, {});
}

export async function removerQuestao(simuladoId: string, questaoId: string): Promise<Resultado> {
  await exigirEquipeNaAcao();
  const s = await lerSimulado(simuladoId);
  if (!s) return { ok: false, mensagem: "Simulado não encontrado." };
  if (!idSchema.safeParse(questaoId).success) return { ok: false, mensagem: "Questão inválida." };
  if (s.status === "PUBLICADO" && s._count.questoes <= 1) {
    return { ok: false, mensagem: "Simulado publicado não pode ficar vazio. Volte para rascunho antes." };
  }
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.simuladoQuestao.delete({ where: { simuladoId_questaoId: { simuladoId, questaoId } } });
      await renumerar(tx, simuladoId);
    });
    refresh();
    return { ok: true };
  }, {});
}

/** Troca a questão de lugar com a vizinha de cima (-1) ou de baixo (+1). */
export async function moverQuestao(simuladoId: string, questaoId: string, direcao: -1 | 1): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(simuladoId).success || !idSchema.safeParse(questaoId).success) {
    return { ok: false, mensagem: "Questão inválida." };
  }
  if (direcao !== -1 && direcao !== 1) return { ok: false, mensagem: "Direção inválida." };
  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      const atual = await tx.simuladoQuestao.findUnique({
        where: { simuladoId_questaoId: { simuladoId, questaoId } },
        select: { ordem: true },
      });
      if (!atual) return;
      const vizinha = await tx.simuladoQuestao.findFirst({
        where: { simuladoId, ordem: direcao === -1 ? { lt: atual.ordem } : { gt: atual.ordem } },
        orderBy: { ordem: direcao === -1 ? "desc" : "asc" },
        select: { questaoId: true, ordem: true },
      });
      if (!vizinha) return;
      await tx.simuladoQuestao.update({
        where: { simuladoId_questaoId: { simuladoId, questaoId } },
        data: { ordem: vizinha.ordem },
      });
      await tx.simuladoQuestao.update({
        where: { simuladoId_questaoId: { simuladoId, questaoId: vizinha.questaoId } },
        data: { ordem: atual.ordem },
      });
    });
    refresh();
    return { ok: true };
  }, {});
}

/** Fisher–Yates com o sorteio do crypto: a ordem não é previsível. */
function embaralhar<T>(lista: T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copia[i], copia[j]] = [copia[j] as T, copia[i] as T];
  }
  return copia;
}

/** Assunto escolhido + todos os subassuntos dele (sortear "Sintaxe" inclui "Crase"). */
async function assuntoEDescendentes(disciplinaId: string, assuntoId: string): Promise<string[]> {
  const todos = await prisma.assunto.findMany({ where: { disciplinaId }, select: { id: true, paiId: true } });
  const filhos = new Map<string, string[]>();
  for (const a of todos) if (a.paiId) filhos.set(a.paiId, [...(filhos.get(a.paiId) ?? []), a.id]);
  const resultado: string[] = [];
  const pilha = [assuntoId];
  while (pilha.length > 0) {
    const atual = pilha.pop() as string;
    resultado.push(atual);
    pilha.push(...(filhos.get(atual) ?? []));
  }
  return resultado;
}

/**
 * "Gerar por regra": sorteia questões publicadas de cada disciplina (ou assunto)
 * que ainda não estão no simulado e coloca no fim da lista.
 */
export async function gerarPorRegra(simuladoId: string, entrada: unknown): Promise<Resultado> {
  await exigirEquipeNaAcao();
  const s = await lerSimulado(simuladoId);
  if (!s) return { ok: false, mensagem: "Simulado não encontrado." };
  const v = regraSimuladoSchema.safeParse(entrada);
  if (!v.success) {
    const erros = errosPorCampo(v.error);
    return { ok: false, erros, mensagem: erros.itens ?? "Confira as quantidades." };
  }
  const doEdital = new Set(s.concurso.disciplinas.map((d) => d.disciplinaId));
  const itens = v.data.itens.filter((i) => i.quantidade > 0);
  if (itens.some((i) => !doEdital.has(i.disciplinaId))) {
    return { ok: false, mensagem: "Só dá para sortear das disciplinas deste concurso." };
  }
  const pedidas = itens.reduce((t, i) => t + i.quantidade, 0);
  if (s._count.questoes + pedidas > MAX_QUESTOES_SIMULADO) {
    return {
      ok: false,
      mensagem: `Passaria de ${MAX_QUESTOES_SIMULADO} questões. Já há ${s._count.questoes} no simulado.`,
    };
  }

  const nomes = new Map(
    (
      await prisma.disciplina.findMany({
        where: { id: { in: itens.map((i) => i.disciplinaId) } },
        select: { id: true, nome: true },
      })
    ).map((d) => [d.id, d.nome]),
  );
  const escolhidas: string[] = [];
  const faltas: string[] = [];
  for (const item of itens) {
    const assuntos = item.assuntoId ? await assuntoEDescendentes(item.disciplinaId, item.assuntoId) : null;
    const candidatas = await prisma.questao.findMany({
      where: {
        status: "PUBLICADA",
        disciplinaId: item.disciplinaId,
        id: { notIn: escolhidas },
        simulados: { none: { simuladoId } },
        ...(assuntos ? { assuntos: { some: { assuntoId: { in: assuntos } } } } : {}),
      },
      select: { id: true },
    });
    const sorteadas = embaralhar(candidatas.map((c) => c.id)).slice(0, item.quantidade);
    escolhidas.push(...sorteadas);
    if (sorteadas.length < item.quantidade) {
      faltas.push(
        `${nomes.get(item.disciplinaId) ?? "disciplina"}: pedidas ${item.quantidade}, havia ${sorteadas.length}`,
      );
    }
  }
  if (escolhidas.length === 0) {
    return {
      ok: false,
      mensagem: "Nenhuma questão disponível com essa regra (todas já estão no simulado ou não há publicadas).",
    };
  }

  return gravar(async () => {
    await prisma.$transaction(async (tx) => {
      const ultima = await tx.simuladoQuestao.aggregate({ where: { simuladoId }, _max: { ordem: true } });
      const inicio = (ultima._max.ordem ?? -1) + 1;
      await tx.simuladoQuestao.createMany({
        data: escolhidas.map((questaoId, i) => ({ simuladoId, questaoId, ordem: inicio + i })),
      });
    });
    refresh();
    const base = `${escolhidas.length} ${escolhidas.length === 1 ? "questão adicionada" : "questões adicionadas"}.`;
    return { ok: true, mensagem: faltas.length > 0 ? `${base} Faltaram: ${faltas.join("; ")}.` : base };
  }, {});
}

// --- Ordem das questões ------------------------------------------------------

export type ModoReordenar = "disciplina" | "embaralhar" | "embaralhar-disciplina";

/**
 * Reorganiza as questões já no simulado: agrupa por disciplina (ordem do
 * edital), embaralha tudo, ou embaralha dentro de cada disciplina. A ordem do
 * aluno pode ainda ser embaralhada por tentativa (campo "Ordem para o aluno").
 */
export async function reordenarSimulado(simuladoId: string, modo: ModoReordenar): Promise<Resultado> {
  await exigirEquipeNaAcao();
  if (!idSchema.safeParse(simuladoId).success) return { ok: false, mensagem: "Simulado inválido." };
  if (!["disciplina", "embaralhar", "embaralhar-disciplina"].includes(modo)) {
    return { ok: false, mensagem: "Opção inválida." };
  }
  const s = await prisma.simulado.findUnique({
    where: { id: simuladoId },
    select: {
      concurso: { select: { disciplinas: { orderBy: { ordem: "asc" }, select: { disciplinaId: true } } } },
      questoes: { orderBy: { ordem: "asc" }, select: { questaoId: true, questao: { select: { disciplinaId: true } } } },
    },
  });
  if (!s) return { ok: false, mensagem: "Simulado não encontrado." };
  if (s.questoes.length < 2) return { ok: false, mensagem: "Adicione pelo menos duas questões." };
  const edital = s.concurso.disciplinas.map((d) => d.disciplinaId);
  const itens = s.questoes.map((q) => ({ questaoId: q.questaoId, disciplinaId: q.questao.disciplinaId }));
  // Sorteio do crypto: a ordem não é previsível.
  const sortear = () => randomInt(2 ** 32) / 2 ** 32;
  const nova =
    modo === "disciplina"
      ? organizarPorDisciplina(itens, edital)
      : modo === "embaralhar"
        ? embaralharCom(itens, sortear)
        : embaralharDentroDasDisciplinas(itens, sortear, edital);
  return gravar(async () => {
    await prisma.$transaction(
      nova.map((q, ordem) =>
        prisma.simuladoQuestao.update({
          where: { simuladoId_questaoId: { simuladoId, questaoId: q.questaoId } },
          data: { ordem },
        }),
      ),
    );
    refresh();
    return {
      ok: true,
      mensagem:
        modo === "disciplina"
          ? "Questões organizadas por disciplina."
          : modo === "embaralhar"
            ? "Questões embaralhadas."
            : "Questões embaralhadas dentro de cada disciplina.",
    };
  }, {});
}
