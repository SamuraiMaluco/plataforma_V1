// Popula o banco com dados de TESTE: 20 questões (com banca e órgão fictícios na origem)
// e um concurso de exemplo com um simulado publicado usando todas elas.
// Pode rodar quantas vezes quiser: atualiza em vez de duplicar (usa codigoExterno).
//
//   pnpm db:seed
//
// Precisa de pelo menos um admin (as questões precisam de um autor).

import { existsSync } from "node:fs";
import path from "node:path";
import { alternativasParaGravar, questaoSchema, slugificar } from "@app/validators";
import { ANO, BANCA, CONCURSO, ORGAO, QUESTOES, SIMULADO } from "./questoes";

const env = path.resolve(import.meta.dirname, "../../../../.env");
if (existsSync(env)) process.loadEnvFile(env);

// Importado depois de carregar o .env: o cliente lê DATABASE_URL ao ser criado.
const { prisma } = await import("../../src/index");

async function garantirAssunto(disciplinaId: string, caminho: string[]): Promise<string> {
  let paiId: string | null = null;
  for (const nome of caminho) {
    const slug = slugificar(nome);
    const existente: { id: string } | null = await prisma.assunto.findFirst({
      where: { disciplinaId, paiId, slug },
      select: { id: true },
    });
    const assunto: { id: string } =
      existente ?? (await prisma.assunto.create({ data: { nome, slug, disciplinaId, paiId }, select: { id: true } }));
    paiId = assunto.id;
  }
  if (!paiId) throw new Error("Caminho de assunto vazio.");
  return paiId;
}

async function principal() {
  const admin = await prisma.user.findFirst({ where: { papel: "ADMIN" }, orderBy: { createdAt: "asc" } });
  if (!admin) {
    throw new Error("Nenhum admin encontrado. Crie sua conta pelo site e rode o UPDATE do README para virar admin.");
  }

  const banca = await prisma.banca.upsert({
    where: { sigla: BANCA.sigla },
    update: { nome: BANCA.nome },
    create: BANCA,
  });
  const orgao =
    (await prisma.orgao.findFirst({ where: { sigla: ORGAO.sigla, esfera: ORGAO.esfera, uf: null } })) ??
    (await prisma.orgao.create({ data: ORGAO }));
  const ids: string[] = [];
  let criadas = 0;
  let atualizadas = 0;
  for (const s of QUESTOES) {
    const disciplina = await prisma.disciplina.upsert({
      where: { slug: slugificar(s.disciplina) },
      update: {},
      create: { nome: s.disciplina, slug: slugificar(s.disciplina) },
    });
    const assuntoId = await garantirAssunto(disciplina.id, s.assunto);

    // Mesma validação do editor do admin: se uma questão daqui estiver errada, para tudo.
    const entrada =
      s.tipo === "CERTO_ERRADO"
        ? { tipo: s.tipo, gabarito: s.gabarito }
        : {
            tipo: s.tipo,
            alternativas: s.alternativas.map((texto, i) => ({
              letra: "ABCDE"[i],
              texto,
              correta: "ABCDE"[i] === s.correta,
            })),
          };
    const q = questaoSchema.parse({
      ...entrada,
      status: "PUBLICADA",
      enunciado: s.enunciado,
      comentario: s.comentario,
      disciplinaId: disciplina.id,
      assuntoIds: [assuntoId],
      bancaId: banca.id,
      orgaoId: orgao.id,
      ano: ANO,
    });

    const dados = {
      tipo: q.tipo,
      status: q.status,
      enunciado: q.enunciado,
      comentario: q.comentario ?? null,
      disciplinaId: q.disciplinaId,
      bancaId: banca.id,
      orgaoId: orgao.id,
      ano: ANO,
    };
    const alternativas = alternativasParaGravar(q);

    const questaoId = await prisma.$transaction(async (tx) => {
      const existente = await tx.questao.findUnique({ where: { codigoExterno: s.codigo }, select: { id: true } });
      if (existente) {
        await tx.alternativa.deleteMany({ where: { questaoId: existente.id } });
        await tx.questaoAssunto.deleteMany({ where: { questaoId: existente.id } });
        await tx.questao.update({
          where: { id: existente.id },
          data: { ...dados, alternativas: { create: alternativas }, assuntos: { create: [{ assuntoId }] } },
        });
        atualizadas++;
        return existente.id;
      }
      const nova = await tx.questao.create({
        data: {
          ...dados,
          codigoExterno: s.codigo,
          criadoPorId: admin.id,
          alternativas: { create: alternativas },
          assuntos: { create: [{ assuntoId }] },
        },
        select: { id: true },
      });
      criadas++;
      return nova.id;
    });
    ids.push(questaoId);
  }

  // Concurso com as disciplinas das questões, na ordem em que aparecem.
  const disciplinaIds = [
    ...new Set(
      (await prisma.questao.findMany({ where: { id: { in: ids } }, select: { id: true, disciplinaId: true } }))
        .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
        .map((q) => q.disciplinaId),
    ),
  ];
  const concurso = await prisma.$transaction(async (tx) => {
    const c = await tx.concurso.upsert({
      where: { slug: slugificar(CONCURSO.nome) },
      update: { descricao: CONCURSO.descricao, status: "PUBLICADO" },
      create: { ...CONCURSO, slug: slugificar(CONCURSO.nome), status: "PUBLICADO" },
    });
    await tx.concursoDisciplina.deleteMany({ where: { concursoId: c.id } });
    await tx.concursoDisciplina.createMany({
      data: disciplinaIds.map((disciplinaId, ordem) => ({ concursoId: c.id, disciplinaId, ordem })),
    });
    const s = await tx.simulado.upsert({
      where: { concursoId_titulo: { concursoId: c.id, titulo: SIMULADO.titulo } },
      update: { tempoMinutos: SIMULADO.tempoMinutos, status: "PUBLICADO" },
      create: { ...SIMULADO, concursoId: c.id, status: "PUBLICADO" },
    });
    await tx.simuladoQuestao.deleteMany({ where: { simuladoId: s.id } });
    await tx.simuladoQuestao.createMany({
      data: ids.map((questaoId, ordem) => ({ simuladoId: s.id, questaoId, ordem })),
    });
    return c;
  });

  console.info(
    `Questões: ${criadas} criadas, ${atualizadas} atualizadas (origem ${BANCA.sigla} · ${ORGAO.sigla} · ${ANO}).`,
  );
  console.info(`Concurso "${concurso.nome}" com o simulado "${SIMULADO.titulo}" (${ids.length} questões).`);
}

try {
  await principal();
} catch (erro) {
  console.error(`\nNão foi possível popular o banco: ${erro instanceof Error ? erro.message : erro}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
