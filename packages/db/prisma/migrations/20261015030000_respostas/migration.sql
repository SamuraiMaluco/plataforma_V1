-- Respostas do aluno no modo Questões.

-- CreateTable
CREATE TABLE "respostas" (
    "id" UUID NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "questaoId" UUID NOT NULL,
    "letra" CHAR(1) NOT NULL,
    "correta" BOOLEAN NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "respostas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "respostas_usuarioId_questaoId_idx" ON "respostas"("usuarioId", "questaoId");

-- CreateIndex
CREATE INDEX "respostas_usuarioId_criadaEm_idx" ON "respostas"("usuarioId", "criadaEm");

-- AddForeignKey
ALTER TABLE "respostas" ADD CONSTRAINT "respostas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respostas" ADD CONSTRAINT "respostas_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
