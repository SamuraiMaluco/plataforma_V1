-- Módulos do curso: divisão livre (por assunto, etapa ou nível). Não apaga nada.
-- Cursos que já existem ganham um módulo por matéria que tinha aulas ou
-- materiais, na ordem do edital, com as aulas e os materiais dentro: o aluno
-- continua vendo o curso como antes.

-- CreateTable
CREATE TABLE "modulos" (
    "id" UUID NOT NULL,
    "concursoId" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "ordem" SMALLINT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "modulos_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "cursos_aulas" ADD COLUMN     "moduloId" UUID;

-- AlterTable
ALTER TABLE "materiais" ADD COLUMN     "moduloId" UUID;

-- CreateIndex
CREATE INDEX "modulos_concursoId_ordem_idx" ON "modulos"("concursoId", "ordem");

-- CreateIndex
CREATE INDEX "cursos_aulas_moduloId_idx" ON "cursos_aulas"("moduloId");

-- CreateIndex
CREATE INDEX "materiais_moduloId_idx" ON "materiais"("moduloId");

-- AddForeignKey
ALTER TABLE "modulos" ADD CONSTRAINT "modulos_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cursos_aulas" ADD CONSTRAINT "cursos_aulas_moduloId_fkey" FOREIGN KEY ("moduloId") REFERENCES "modulos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiais" ADD CONSTRAINT "materiais_moduloId_fkey" FOREIGN KEY ("moduloId") REFERENCES "modulos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Dados: um módulo por matéria (com aulas ou materiais) de cada curso.
CREATE TEMP TABLE "_mapa_modulos" AS
SELECT gen_random_uuid() AS "moduloId", cd."concursoId", cd."disciplinaId", cd."ordem", d."nome"
FROM "concursos_disciplinas" cd
JOIN "disciplinas" d ON d."id" = cd."disciplinaId"
WHERE EXISTS (
    SELECT 1 FROM "cursos_aulas" ca JOIN "aulas" a ON a."id" = ca."aulaId"
    WHERE ca."concursoId" = cd."concursoId" AND a."disciplinaId" = cd."disciplinaId"
) OR EXISTS (
    SELECT 1 FROM "materiais" mt WHERE mt."concursoId" = cd."concursoId" AND mt."disciplinaId" = cd."disciplinaId"
);

INSERT INTO "modulos" ("id", "concursoId", "titulo", "ordem")
SELECT "moduloId", "concursoId", "nome", "ordem" FROM "_mapa_modulos";

UPDATE "cursos_aulas" ca SET "moduloId" = m."moduloId"
FROM "aulas" a, "_mapa_modulos" m
WHERE a."id" = ca."aulaId" AND m."concursoId" = ca."concursoId" AND m."disciplinaId" = a."disciplinaId";

UPDATE "materiais" mt SET "moduloId" = m."moduloId"
FROM "_mapa_modulos" m
WHERE m."concursoId" = mt."concursoId" AND m."disciplinaId" = mt."disciplinaId";

DROP TABLE "_mapa_modulos";
