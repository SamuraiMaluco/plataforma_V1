-- CreateEnum
CREATE TYPE "TipoQuestao" AS ENUM ('MULTIPLA_ESCOLHA', 'CERTO_ERRADO');

-- CreateEnum
CREATE TYPE "StatusQuestao" AS ENUM ('RASCUNHO', 'PUBLICADA', 'ANULADA', 'DESATUALIZADA');

-- CreateEnum
CREATE TYPE "Escolaridade" AS ENUM ('FUNDAMENTAL', 'MEDIO', 'SUPERIOR');

-- CreateEnum
CREATE TYPE "Esfera" AS ENUM ('FEDERAL', 'ESTADUAL', 'MUNICIPAL');

-- CreateTable
CREATE TABLE "disciplinas" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disciplinas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assuntos" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "disciplinaId" UUID NOT NULL,
    "paiId" UUID,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assuntos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bancas" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "sigla" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bancas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orgaos" (
    "id" UUID NOT NULL,
    "nome" TEXT NOT NULL,
    "sigla" TEXT NOT NULL,
    "esfera" "Esfera" NOT NULL,
    "uf" CHAR(2),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orgaos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "provas" (
    "id" UUID NOT NULL,
    "bancaId" UUID NOT NULL,
    "orgaoId" UUID NOT NULL,
    "cargo" TEXT NOT NULL,
    "ano" SMALLINT NOT NULL,
    "escolaridade" "Escolaridade" NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "provas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questoes" (
    "id" UUID NOT NULL,
    "numero" SERIAL NOT NULL,
    "tipo" "TipoQuestao" NOT NULL,
    "status" "StatusQuestao" NOT NULL DEFAULT 'RASCUNHO',
    "enunciado" TEXT NOT NULL,
    "comentario" TEXT,
    "disciplinaId" UUID NOT NULL,
    "provaId" UUID,
    "codigoExterno" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questoes_assuntos" (
    "questaoId" UUID NOT NULL,
    "assuntoId" UUID NOT NULL,

    CONSTRAINT "questoes_assuntos_pkey" PRIMARY KEY ("questaoId","assuntoId")
);

-- CreateTable
CREATE TABLE "alternativas" (
    "id" UUID NOT NULL,
    "questaoId" UUID NOT NULL,
    "letra" CHAR(1) NOT NULL,
    "texto" TEXT NOT NULL,
    "correta" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "alternativas_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "disciplinas_slug_key" ON "disciplinas"("slug");

-- CreateIndex
CREATE INDEX "assuntos_paiId_idx" ON "assuntos"("paiId");

-- CreateIndex
CREATE UNIQUE INDEX "assuntos_irmaos_slug_key" ON "assuntos"("disciplinaId", "paiId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "assuntos_raiz_slug_key" ON "assuntos"("disciplinaId", "slug") WHERE ("paiId" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "bancas_sigla_key" ON "bancas"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "orgaos_sigla_esfera_uf_key" ON "orgaos"("sigla", "esfera", "uf");

-- CreateIndex
CREATE UNIQUE INDEX "orgaos_sigla_esfera_sem_uf_key" ON "orgaos"("sigla", "esfera") WHERE ("uf" IS NULL);

-- CreateIndex
CREATE INDEX "provas_ano_idx" ON "provas"("ano");

-- CreateIndex
CREATE UNIQUE INDEX "provas_bancaId_orgaoId_cargo_ano_key" ON "provas"("bancaId", "orgaoId", "cargo", "ano");

-- CreateIndex
CREATE UNIQUE INDEX "questoes_numero_key" ON "questoes"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "questoes_codigoExterno_key" ON "questoes"("codigoExterno");

-- CreateIndex
CREATE INDEX "questoes_status_disciplinaId_idx" ON "questoes"("status", "disciplinaId");

-- CreateIndex
CREATE INDEX "questoes_provaId_idx" ON "questoes"("provaId");

-- CreateIndex
CREATE INDEX "questoes_assuntos_assuntoId_idx" ON "questoes_assuntos"("assuntoId");

-- CreateIndex
CREATE UNIQUE INDEX "alternativas_questaoId_letra_key" ON "alternativas"("questaoId", "letra");

-- CreateIndex
CREATE UNIQUE INDEX "alternativas_uma_correta_key" ON "alternativas"("questaoId") WHERE ("correta" = true);

-- AddForeignKey
ALTER TABLE "assuntos" ADD CONSTRAINT "assuntos_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assuntos" ADD CONSTRAINT "assuntos_paiId_fkey" FOREIGN KEY ("paiId") REFERENCES "assuntos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provas" ADD CONSTRAINT "provas_bancaId_fkey" FOREIGN KEY ("bancaId") REFERENCES "bancas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "provas" ADD CONSTRAINT "provas_orgaoId_fkey" FOREIGN KEY ("orgaoId") REFERENCES "orgaos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "questoes_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "questoes_provaId_fkey" FOREIGN KEY ("provaId") REFERENCES "provas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "questoes_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes_assuntos" ADD CONSTRAINT "questoes_assuntos_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questoes_assuntos" ADD CONSTRAINT "questoes_assuntos_assuntoId_fkey" FOREIGN KEY ("assuntoId") REFERENCES "assuntos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alternativas" ADD CONSTRAINT "alternativas_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
