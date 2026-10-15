// Popula o banco com dados de TESTE: uma banca, um órgão, uma prova e 20 questões.
// Pode rodar quantas vezes quiser: atualiza em vez de duplicar (usa codigoExterno).
//
//   pnpm db:seed
//
// Precisa de pelo menos um admin (as questões precisam de um autor).

import { existsSync } from "node:fs";
import path from "node:path";
import { alternativasParaGravar, questaoSchema, slugificar } from "@app/validators";
import { BANCA, ORGAO, PROVA, QUESTOES } from "./questoes";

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
  const prova = await prisma.prova.upsert({
    where: { bancaId_orgaoId_cargo_ano: { bancaId: banca.id, orgaoId: orgao.id, cargo: PROVA.cargo, ano: PROVA.ano } },
    update: { escolaridade: PROVA.escolaridade },
    create: { ...PROVA, bancaId: banca.id, orgaoId: orgao.id },
  });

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
      provaId: prova.id,
    });

    const dados = {
      tipo: q.tipo,
      status: q.status,
      enunciado: q.enunciado,
      comentario: q.comentario ?? null,
      disciplinaId: q.disciplinaId,
      provaId: prova.id,
    };
    const alternativas = alternativasParaGravar(q);

    await prisma.$transaction(async (tx) => {
      const existente = await tx.questao.findUnique({ where: { codigoExterno: s.codigo }, select: { id: true } });
      if (existente) {
        await tx.alternativa.deleteMany({ where: { questaoId: existente.id } });
        await tx.questaoAssunto.deleteMany({ where: { questaoId: existente.id } });
        await tx.questao.update({
          where: { id: existente.id },
          data: { ...dados, alternativas: { create: alternativas }, assuntos: { create: [{ assuntoId }] } },
        });
        atualizadas++;
      } else {
        await tx.questao.create({
          data: {
            ...dados,
            codigoExterno: s.codigo,
            criadoPorId: admin.id,
            alternativas: { create: alternativas },
            assuntos: { create: [{ assuntoId }] },
          },
        });
        criadas++;
      }
    });
  }

  console.info(`Prova de teste: ${BANCA.sigla} · ${ORGAO.sigla} · ${PROVA.ano} · ${PROVA.cargo}`);
  console.info(`Questões: ${criadas} criadas, ${atualizadas} atualizadas.`);
}

try {
  await principal();
} catch (erro) {
  console.error(`\nNão foi possível popular o banco: ${erro instanceof Error ? erro.message : erro}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
