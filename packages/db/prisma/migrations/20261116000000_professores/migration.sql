-- Professores, autoria e compilados. Só acrescenta: nada existente muda de valor.

ALTER TYPE "Papel" ADD VALUE 'PROFESSOR';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PROFESSOR_CONVIDADO';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PROFESSOR_ACEITOU';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PROFESSOR_REVOGADO';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PROFESSOR_REATIVADO';

CREATE TYPE "TipoCompilado" AS ENUM ('QUESTOES', 'AULAS', 'SIMULADOS');

-- Conta: foto e período como professor.
ALTER TABLE "usuarios" ADD COLUMN "fotoChave" TEXT,
  ADD COLUMN "professorDesde" TIMESTAMP(3),
  ADD COLUMN "professorRevogadoEm" TIMESTAMP(3);
CREATE UNIQUE INDEX "usuarios_fotoChave_key" ON "usuarios"("fotoChave");

-- Autoria (conteúdo antigo fica sem autor).
ALTER TABLE "concursos" ADD COLUMN "autorId" TEXT;
ALTER TABLE "aulas" ADD COLUMN "autorId" TEXT;
ALTER TABLE "simulados" ADD COLUMN "autorId" TEXT;
CREATE INDEX "concursos_autorId_idx" ON "concursos"("autorId");
CREATE INDEX "aulas_autorId_idx" ON "aulas"("autorId");
CREATE INDEX "simulados_autorId_idx" ON "simulados"("autorId");
ALTER TABLE "concursos" ADD CONSTRAINT "concursos_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "aulas" ADD CONSTRAINT "aulas_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "simulados" ADD CONSTRAINT "simulados_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Convites.
CREATE TABLE "convites_professor" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "criadoPorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "aceitoEm" TIMESTAMP(3),
    "aceitoPorId" TEXT,
    "canceladoEm" TIMESTAMP(3),
    CONSTRAINT "convites_professor_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "convites_professor_tokenHash_key" ON "convites_professor"("tokenHash");
CREATE INDEX "convites_professor_email_idx" ON "convites_professor"("email");
ALTER TABLE "convites_professor" ADD CONSTRAINT "convites_professor_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Compilados.
CREATE TABLE "compilados" (
    "id" UUID NOT NULL,
    "titulo" TEXT NOT NULL,
    "tipo" "TipoCompilado" NOT NULL,
    "autorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "compilados_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "compilados_tipo_atualizadoEm_idx" ON "compilados"("tipo", "atualizadoEm");
CREATE INDEX "compilados_autorId_idx" ON "compilados"("autorId");
ALTER TABLE "compilados" ADD CONSTRAINT "compilados_autorId_fkey" FOREIGN KEY ("autorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "compilados_questoes" (
    "compiladoId" UUID NOT NULL,
    "questaoId" UUID NOT NULL,
    "adicionadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "compilados_questoes_pkey" PRIMARY KEY ("compiladoId", "questaoId")
);
CREATE INDEX "compilados_questoes_questaoId_idx" ON "compilados_questoes"("questaoId");
ALTER TABLE "compilados_questoes" ADD CONSTRAINT "compilados_questoes_compiladoId_fkey" FOREIGN KEY ("compiladoId") REFERENCES "compilados"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compilados_questoes" ADD CONSTRAINT "compilados_questoes_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compilados_aulas" (
    "compiladoId" UUID NOT NULL,
    "aulaId" UUID NOT NULL,
    "adicionadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "compilados_aulas_pkey" PRIMARY KEY ("compiladoId", "aulaId")
);
CREATE INDEX "compilados_aulas_aulaId_idx" ON "compilados_aulas"("aulaId");
ALTER TABLE "compilados_aulas" ADD CONSTRAINT "compilados_aulas_compiladoId_fkey" FOREIGN KEY ("compiladoId") REFERENCES "compilados"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compilados_aulas" ADD CONSTRAINT "compilados_aulas_aulaId_fkey" FOREIGN KEY ("aulaId") REFERENCES "aulas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "compilados_simulados" (
    "compiladoId" UUID NOT NULL,
    "simuladoId" UUID NOT NULL,
    "adicionadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "compilados_simulados_pkey" PRIMARY KEY ("compiladoId", "simuladoId")
);
CREATE INDEX "compilados_simulados_simuladoId_idx" ON "compilados_simulados"("simuladoId");
ALTER TABLE "compilados_simulados" ADD CONSTRAINT "compilados_simulados_compiladoId_fkey" FOREIGN KEY ("compiladoId") REFERENCES "compilados"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compilados_simulados" ADD CONSTRAINT "compilados_simulados_simuladoId_fkey" FOREIGN KEY ("simuladoId") REFERENCES "simulados"("id") ON DELETE CASCADE ON UPDATE CASCADE;
