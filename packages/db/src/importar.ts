import { createHash } from "node:crypto";
import type { OpcoesImportacao, QuestaoImportada } from "@app/validators";
import { slugificar } from "@app/validators";
import type { Prisma, PrismaClient } from "./generated/prisma/client";

// Grava questões importadas (já validadas por `analisarArquivo`). Usado pela
// tela do admin e pelo comando `pnpm db:importar`.
//
// - Tudo numa transação: ou entra o arquivo inteiro, ou nada.
// - `simular: true` faz exatamente o mesmo caminho e desfaz no fim: a prévia
//   mostra o que vai acontecer de verdade.
// - Reimportar o mesmo arquivo não duplica: cada questão tem um código
//   (o do arquivo, ou um gerado do enunciado).

export type ResultadoItem = {
  indice: number;
  codigo: string;
  resultado: "nova" | "atualizada" | "pulada" | "erro";
  status?: "RASCUNHO" | "PUBLICADA";
  mensagem?: string;
};

export type RelatorioImportacao = {
  novas: number;
  atualizadas: number;
  puladas: number;
  comErro: number;
  comoRascunho: number;
  noSimulado: number;
  criados: { disciplinas: string[]; assuntos: string[]; bancas: string[]; orgaos: string[] };
  itens: ResultadoItem[];
};

class Desfazer extends Error {}
class ErroDeItem extends Error {}

const LIMITE_SIMULADO = 200;

/** Código estável para quem não mandou "codigo": mesma disciplina + mesmo enunciado = mesma questão. */
export function codigoAutomatico(q: Pick<QuestaoImportada, "disciplina" | "enunciado">): string {
  const base = `${slugificar(q.disciplina)}|${q.enunciado.toLowerCase().replace(/\s+/g, " ").trim()}`;
  return `auto:${createHash("sha256").update(base).digest("hex").slice(0, 32)}`;
}

export async function importarQuestoes(
  cliente: PrismaClient,
  itens: QuestaoImportada[],
  opcoes: OpcoesImportacao & { autorId: string; simular: boolean },
): Promise<RelatorioImportacao> {
  const relatorio: RelatorioImportacao = {
    novas: 0,
    atualizadas: 0,
    puladas: 0,
    comErro: 0,
    comoRascunho: 0,
    noSimulado: 0,
    criados: { disciplinas: [], assuntos: [], bancas: [], orgaos: [] },
    itens: [],
  };

  try {
    await cliente.$transaction(
      async (tx) => {
        const cache = await prepararCache(tx);
        const paraSimulado: string[] = [];

        for (const q of itens) {
          const codigo = q.codigo ?? codigoAutomatico(q);
          try {
            const r = await gravarUma(tx, q, codigo, opcoes, cache, relatorio);
            relatorio.itens.push(r);
            if (r.resultado === "nova") relatorio.novas++;
            if (r.resultado === "atualizada") relatorio.atualizadas++;
            if (r.resultado === "pulada") relatorio.puladas++;
            if (r.resultado !== "pulada" && r.status === "RASCUNHO" && opcoes.status === "PUBLICADA") {
              relatorio.comoRascunho++;
            }
            if (opcoes.simuladoId && r.id && r.publicada) paraSimulado.push(r.id);
          } catch (erro) {
            if (!(erro instanceof ErroDeItem)) throw erro;
            relatorio.comErro++;
            relatorio.itens.push({ indice: q.indice, codigo, resultado: "erro", mensagem: erro.message });
          }
        }

        if (opcoes.simuladoId) relatorio.noSimulado = await colocarNoSimulado(tx, opcoes.simuladoId, paraSimulado);
        if (opcoes.simular) throw new Desfazer();
      },
      // Arquivo grande (até 2000 questões) num computador lento: tempo de sobra.
      { timeout: 300_000, maxWait: 20_000 },
    );
  } catch (erro) {
    if (!(erro instanceof Desfazer)) throw erro;
  }
  return relatorio;
}

type Cache = {
  disciplinas: Map<string, string>; // slug -> id
  assuntos: Map<string, string>; // disciplinaId|paiId|slug -> id
  assuntosCarregados: Set<string>;
  bancas: Map<string, string>; // SIGLA -> id
  orgaos: { id: string; sigla: string; uf: string | null }[];
};

async function prepararCache(tx: Prisma.TransactionClient): Promise<Cache> {
  const [disciplinas, bancas, orgaos] = await Promise.all([
    tx.disciplina.findMany({ select: { id: true, slug: true } }),
    tx.banca.findMany({ select: { id: true, sigla: true } }),
    tx.orgao.findMany({ select: { id: true, sigla: true, uf: true } }),
  ]);
  return {
    disciplinas: new Map(disciplinas.map((d) => [d.slug, d.id])),
    assuntos: new Map(),
    assuntosCarregados: new Set(),
    bancas: new Map(bancas.map((b) => [b.sigla.toUpperCase(), b.id])),
    orgaos,
  };
}

async function disciplinaId(
  tx: Prisma.TransactionClient,
  nome: string,
  criar: boolean,
  cache: Cache,
  rel: RelatorioImportacao,
) {
  const slug = slugificar(nome);
  const existente = cache.disciplinas.get(slug);
  if (existente) return existente;
  if (!criar) throw new ErroDeItem(`Disciplina "${nome}" não está cadastrada.`);
  const nova = await tx.disciplina.create({ data: { nome, slug }, select: { id: true } });
  cache.disciplinas.set(slug, nova.id);
  rel.criados.disciplinas.push(nome);
  return nova.id;
}

async function assuntoId(
  tx: Prisma.TransactionClient,
  discId: string,
  caminho: string[],
  criar: boolean,
  cache: Cache,
  rel: RelatorioImportacao,
): Promise<string | null> {
  if (caminho.length === 0) return null;
  if (!cache.assuntosCarregados.has(discId)) {
    const todos = await tx.assunto.findMany({
      where: { disciplinaId: discId },
      select: { id: true, paiId: true, slug: true },
    });
    for (const a of todos) cache.assuntos.set(`${discId}|${a.paiId ?? ""}|${a.slug}`, a.id);
    cache.assuntosCarregados.add(discId);
  }
  let paiId: string | null = null;
  for (const nome of caminho) {
    const slug = slugificar(nome);
    const chave = `${discId}|${paiId ?? ""}|${slug}`;
    let id = cache.assuntos.get(chave);
    if (!id) {
      if (!criar) throw new ErroDeItem(`Assunto "${caminho.join(" › ")}" não está cadastrado.`);
      id = (await tx.assunto.create({ data: { nome, slug, disciplinaId: discId, paiId }, select: { id: true } })).id;
      cache.assuntos.set(chave, id);
      rel.criados.assuntos.push(caminho.slice(0, caminho.indexOf(nome) + 1).join(" › "));
    }
    paiId = id;
  }
  return paiId;
}

async function bancaId(
  tx: Prisma.TransactionClient,
  banca: QuestaoImportada["banca"],
  criar: boolean,
  cache: Cache,
  rel: RelatorioImportacao,
) {
  if (!banca) return null;
  const sigla = (typeof banca === "string" ? banca : banca.sigla).trim().toUpperCase();
  const existente = cache.bancas.get(sigla);
  if (existente) return existente;
  if (!criar) throw new ErroDeItem(`Banca "${sigla}" não está cadastrada.`);
  const nome = typeof banca === "string" ? sigla : (banca.nome ?? sigla);
  const nova = await tx.banca.create({ data: { sigla, nome }, select: { id: true } });
  cache.bancas.set(sigla, nova.id);
  rel.criados.bancas.push(sigla);
  return nova.id;
}

async function orgaoId(
  tx: Prisma.TransactionClient,
  orgao: QuestaoImportada["orgao"],
  criar: boolean,
  cache: Cache,
  rel: RelatorioImportacao,
) {
  if (!orgao) return null;
  const sigla = (typeof orgao === "string" ? orgao : orgao.sigla).trim().toUpperCase();
  const uf = typeof orgao === "string" ? undefined : (orgao.uf ?? null);
  const candidatos = cache.orgaos.filter((o) => o.sigla.toUpperCase() === sigla && (uf === undefined || o.uf === uf));
  if (candidatos.length === 1) return candidatos[0]?.id ?? null;
  if (candidatos.length > 1) {
    throw new ErroDeItem(`Há mais de um órgão "${sigla}" (UFs diferentes). Informe o órgão como objeto, com "uf".`);
  }
  if (typeof orgao === "string") {
    throw new ErroDeItem(
      `Órgão "${sigla}" não está cadastrado. Cadastre no painel ou informe {"sigla","esfera","uf"} no arquivo.`,
    );
  }
  if (!criar) throw new ErroDeItem(`Órgão "${sigla}" não está cadastrado.`);
  if (orgao.esfera === "FEDERAL" && orgao.uf) throw new ErroDeItem(`Órgão federal "${sigla}" não tem UF.`);
  if (orgao.esfera !== "FEDERAL" && !orgao.uf) throw new ErroDeItem(`Órgão "${sigla}" precisa da UF.`);
  const novo = await tx.orgao.create({
    data: { sigla, nome: orgao.nome ?? sigla, esfera: orgao.esfera, uf: orgao.uf ?? null },
    select: { id: true, sigla: true, uf: true },
  });
  cache.orgaos.push(novo);
  rel.criados.orgaos.push(orgao.uf ? `${sigla}-${orgao.uf}` : sigla);
  return novo.id;
}

async function gravarUma(
  tx: Prisma.TransactionClient,
  q: QuestaoImportada,
  codigo: string,
  opcoes: OpcoesImportacao & { autorId: string },
  cache: Cache,
  rel: RelatorioImportacao,
): Promise<ResultadoItem & { id?: string; publicada?: boolean }> {
  const existente = await tx.questao.findUnique({
    where: { codigoExterno: codigo },
    select: { id: true, status: true },
  });
  if (existente && opcoes.duplicadas === "pular") {
    return {
      indice: q.indice,
      codigo,
      resultado: "pulada",
      mensagem: "Já existe no banco.",
      id: existente.id,
      publicada: existente.status === "PUBLICADA",
    };
  }

  // Ordem importa: o que pode recusar a questão (órgão) vem antes de criar
  // qualquer coisa, para uma questão recusada não deixar disciplina órfã.
  const orgao = await orgaoId(tx, q.orgao, opcoes.criarFaltantes, cache, rel);
  const banca = await bancaId(tx, q.banca, opcoes.criarFaltantes, cache, rel);
  const discId = await disciplinaId(tx, q.disciplina, opcoes.criarFaltantes, cache, rel);
  const assId = await assuntoId(tx, discId, q.assunto, opcoes.criarFaltantes, cache, rel);

  // Publicar exige comentário e assunto (mesma regra do editor). Faltou: entra como rascunho.
  const faltas = [!q.comentario && "comentário", !assId && "assunto"].filter(Boolean);
  const status = opcoes.status === "PUBLICADA" && faltas.length === 0 ? "PUBLICADA" : "RASCUNHO";
  const alternativas =
    q.tipo === "CERTO_ERRADO"
      ? [
          { letra: "C", texto: "Certo", correta: q.gabarito === "C" },
          { letra: "E", texto: "Errado", correta: q.gabarito === "E" },
        ]
      : q.alternativas;
  const dados = {
    tipo: q.tipo,
    enunciado: q.enunciado,
    comentario: q.comentario ?? null,
    disciplinaId: discId,
    bancaId: banca,
    orgaoId: orgao,
    ano: q.ano ?? null,
  };
  const assuntos = assId ? [{ assuntoId: assId }] : [];
  const aviso =
    status === "RASCUNHO" && opcoes.status === "PUBLICADA"
      ? `Entrou como rascunho: falta ${faltas.join(" e ")}.`
      : undefined;

  if (existente) {
    // Atualizar mantém o status atual: questão publicada (talvez em simulado) não volta a rascunho.
    await tx.alternativa.deleteMany({ where: { questaoId: existente.id } });
    await tx.questaoAssunto.deleteMany({ where: { questaoId: existente.id } });
    await tx.questao.update({
      where: { id: existente.id },
      data: { ...dados, alternativas: { create: alternativas }, assuntos: { create: assuntos } },
    });
    return {
      indice: q.indice,
      codigo,
      resultado: "atualizada",
      status: existente.status === "PUBLICADA" ? "PUBLICADA" : "RASCUNHO",
      id: existente.id,
      publicada: existente.status === "PUBLICADA",
    };
  }
  const nova = await tx.questao.create({
    data: {
      ...dados,
      status,
      codigoExterno: codigo,
      criadoPorId: opcoes.autorId,
      alternativas: { create: alternativas },
      assuntos: { create: assuntos },
    },
    select: { id: true },
  });
  return {
    indice: q.indice,
    codigo,
    resultado: "nova",
    status,
    mensagem: aviso,
    id: nova.id,
    publicada: status === "PUBLICADA",
  };
}

/** Coloca no fim do simulado as publicadas que ainda não estão lá, até o limite. */
async function colocarNoSimulado(tx: Prisma.TransactionClient, simuladoId: string, ids: string[]): Promise<number> {
  const simulado = await tx.simulado.findUnique({
    where: { id: simuladoId },
    select: { questoes: { select: { questaoId: true, ordem: true } } },
  });
  if (!simulado) throw new Error("Simulado não encontrado.");
  const ja = new Set(simulado.questoes.map((q) => q.questaoId));
  const novas = [...new Set(ids)].filter((id) => !ja.has(id)).slice(0, Math.max(0, LIMITE_SIMULADO - ja.size));
  const inicio = simulado.questoes.reduce((m, q) => Math.max(m, q.ordem), -1) + 1;
  if (novas.length > 0) {
    await tx.simuladoQuestao.createMany({
      data: novas.map((questaoId, i) => ({ simuladoId, questaoId, ordem: inicio + i })),
    });
  }
  return novas.length;
}
