-- Aulas: banco de aulas (vídeo do YouTube + PDF opcional), curso por concurso, aula assistida e anotação ligada à aula.

-- AlterTable
ALTER TABLE "notas" ADD COLUMN     "aulaId" UUID;

-- CreateTable
CREATE TABLE "aulas" (
    "id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "descricao" TEXT,
    "disciplinaId" UUID NOT NULL,
    "assuntoId" UUID,
    "videoId" TEXT NOT NULL,
    "duracaoMinutos" SMALLINT,
    "status" "StatusPublicacao" NOT NULL DEFAULT 'RASCUNHO',
    "materialChave" TEXT,
    "materialNome" TEXT,
    "materialBytes" INTEGER,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "aulas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cursos_aulas" (
    "concursoId" UUID NOT NULL,
    "aulaId" UUID NOT NULL,
    "ordem" SMALLINT NOT NULL,

    CONSTRAINT "cursos_aulas_pkey" PRIMARY KEY ("concursoId","aulaId")
);

-- CreateTable
CREATE TABLE "aulas_assistidas" (
    "usuarioId" TEXT NOT NULL,
    "aulaId" UUID NOT NULL,
    "em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "aulas_assistidas_pkey" PRIMARY KEY ("usuarioId","aulaId")
);

-- CreateIndex
CREATE UNIQUE INDEX "aulas_materialChave_key" ON "aulas"("materialChave");

-- CreateIndex
CREATE INDEX "aulas_disciplinaId_idx" ON "aulas"("disciplinaId");

-- CreateIndex
CREATE INDEX "aulas_assuntoId_idx" ON "aulas"("assuntoId");

-- CreateIndex
CREATE INDEX "cursos_aulas_aulaId_idx" ON "cursos_aulas"("aulaId");

-- CreateIndex
CREATE INDEX "aulas_assistidas_aulaId_idx" ON "aulas_assistidas"("aulaId");

-- CreateIndex
CREATE INDEX "notas_usuarioId_aulaId_idx" ON "notas"("usuarioId", "aulaId");

-- CreateIndex
CREATE INDEX "notas_aulaId_idx" ON "notas"("aulaId");

-- AddForeignKey
ALTER TABLE "notas" ADD CONSTRAINT "notas_aulaId_fkey" FOREIGN KEY ("aulaId") REFERENCES "aulas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aulas" ADD CONSTRAINT "aulas_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aulas" ADD CONSTRAINT "aulas_assuntoId_fkey" FOREIGN KEY ("assuntoId") REFERENCES "assuntos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos_aulas" ADD CONSTRAINT "cursos_aulas_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos_aulas" ADD CONSTRAINT "cursos_aulas_aulaId_fkey" FOREIGN KEY ("aulaId") REFERENCES "aulas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aulas_assistidas" ADD CONSTRAINT "aulas_assistidas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aulas_assistidas" ADD CONSTRAINT "aulas_assistidas_aulaId_fkey" FOREIGN KEY ("aulaId") REFERENCES "aulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
