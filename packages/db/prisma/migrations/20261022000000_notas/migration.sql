-- Anotações do aluno (caderno por disciplina).

-- CreateTable
CREATE TABLE "notas" (
    "id" UUID NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "disciplinaId" UUID NOT NULL,
    "assuntoId" UUID,
    "titulo" TEXT NOT NULL,
    "conteudo" JSONB NOT NULL,
    "texto" TEXT NOT NULL DEFAULT '',
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notas_usuarioId_disciplinaId_idx" ON "notas"("usuarioId", "disciplinaId");

-- CreateIndex
CREATE INDEX "notas_usuarioId_atualizadaEm_idx" ON "notas"("usuarioId", "atualizadaEm");

-- CreateIndex
CREATE INDEX "notas_assuntoId_idx" ON "notas"("assuntoId");

-- AddForeignKey
ALTER TABLE "notas" ADD CONSTRAINT "notas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas" ADD CONSTRAINT "notas_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas" ADD CONSTRAINT "notas_assuntoId_fkey" FOREIGN KEY ("assuntoId") REFERENCES "assuntos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
