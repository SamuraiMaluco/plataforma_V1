-- Concursos e simulados; a questão deixa de pertencer a uma prova.

-- CreateEnum
CREATE TYPE "StatusPublicacao" AS ENUM ('RASCUNHO', 'PUBLICADO');

-- DropForeignKey
ALTER TABLE "provas" DROP CONSTRAINT "provas_bancaId_fkey";

-- DropForeignKey
ALTER TABLE "provas" DROP CONSTRAINT "provas_orgaoId_fkey";

-- DropForeignKey
ALTER TABLE "questoes" DROP CONSTRAINT "questoes_provaId_fkey";

-- DropIndex
DROP INDEX "questoes_provaId_idx";

-- AlterTable
ALTER TABLE "questoes" ADD COLUMN     "ano" SMALLINT,
ADD COLUMN     "bancaId" UUID,
ADD COLUMN     "orgaoId" UUID;

-- Escrito à mão: a prova vira etiqueta na própria questão (banca, órgão e ano)
-- antes de a tabela de provas sumir. Nenhuma questão perde a origem.
UPDATE "questoes" q
SET "bancaId" = p."bancaId", "orgaoId" = p."orgaoId", "ano" = p."ano"
FROM "provas" p
WHERE q."provaId" = p."id";

ALTER TABLE "questoes" DROP COLUMN "provaId";

-- DropTable
DROP TABLE "provas";

-- DropEnum
DROP TYPE "Escolaridade";

-- CreateTable
CREATE TABLE "concursos" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "descricao" TEXT,
    "status" "StatusPublicacao" NOT NULL DEFAULT 'RASCUNHO',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "concursos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "concursos_disciplinas" (
    "concursoId" UUID NOT NULL,
    "disciplinaId" UUID NOT NULL,
    "ordem" SMALLINT NOT NULL,

    CONSTRAINT "concursos_disciplinas_pkey" PRIMARY KEY ("concursoId","disciplinaId")
);

-- CreateTable
CREATE TABLE "simulados" (
    "id" UUID NOT NULL,
    "concursoId" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT,
    "tempoMinutos" SMALLINT,
    "status" "StatusPublicacao" NOT NULL DEFAULT 'RASCUNHO',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "simulados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "simulados_questoes" (
    "simuladoId" UUID NOT NULL,
    "questaoId" UUID NOT NULL,
    "ordem" SMALLINT NOT NULL,

    CONSTRAINT "simulados_questoes_pkey" PRIMARY KEY ("simuladoId","questaoId")
);

-- CreateIndex
CREATE UNIQUE INDEX "concursos_slug_key" ON "concursos"("slug");

-- CreateIndex
CREATE INDEX "concursos_disciplinas_disciplinaId_idx" ON "concursos_disciplinas"("disciplinaId");

-- CreateIndex
CREATE UNIQUE INDEX "simulados_concursoId_titulo_key" ON "simulados"("concursoId", "titulo");

-- CreateIndex
CREATE INDEX "simulados_questoes_questaoId_idx" ON "simulados_questoes"("questaoId");

-- CreateIndex
CREATE INDEX "questoes_bancaId_idx" ON "questoes"("bancaId");

-- CreateIndex
CREATE INDEX "questoes_orgaoId_idx" ON "questoes"("orgaoId");

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "questoes_bancaId_fkey" FOREIGN KEY ("bancaId") REFERENCES "bancas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "questoes_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concursos_disciplinas" ADD CONSTRAINT "concursos_disciplinas_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "concursos_disciplinas" ADD CONSTRAINT "concursos_disciplinas_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulados" ADD CONSTRAINT "simulados_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulados_questoes" ADD CONSTRAINT "simulados_questoes_simuladoId_fkey" FOREIGN KEY ("simuladoId") REFERENCES "simulados"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "simulados_questoes" ADD CONSTRAINT "simulados_questoes_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
