-- Escala: índice da navegação do aluno, resumo das notas, limite de ações.

-- AlterTable
ALTER TABLE "notas" ADD COLUMN     "resumo" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "limites_acao" (
    "chave" TEXT NOT NULL,
    "janela" BIGINT NOT NULL,
    "contagem" INTEGER NOT NULL,

    CONSTRAINT "limites_acao_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "questoes_status_numero_idx" ON "questoes"("status", "numero");

-- Escrito à mão: preenche o resumo das notas que já existem.
UPDATE "notas" SET "resumo" = left("texto", 280);
