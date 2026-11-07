-- Ordem das questões do simulado para o aluno (fixa ou embaralhada por tentativa) e despesas do financeiro.

-- CreateEnum
CREATE TYPE "OrdemSimulado" AS ENUM ('FIXA', 'EMBARALHADA', 'EMBARALHADA_POR_DISCIPLINA');

-- AlterTable
ALTER TABLE "simulados" ADD COLUMN     "ordemAluno" "OrdemSimulado" NOT NULL DEFAULT 'FIXA';

-- CreateTable
CREATE TABLE "despesas" (
    "id" UUID NOT NULL,
    "descricao" TEXT NOT NULL,
    "categoria" TEXT NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "data" DATE NOT NULL,
    "mensal" BOOLEAN NOT NULL DEFAULT false,
    "ate" DATE,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "despesas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "despesas_data_idx" ON "despesas"("data");

-- Escrito à mão: despesa sempre positiva, e a mensal só termina depois de começar.
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_valor_check" CHECK ("valorCentavos" > 0);
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_ate_check" CHECK ("ate" IS NULL OR ("mensal" AND "ate" >= "data"));
