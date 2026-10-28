-- Cursos à venda: preço e tempo de acesso no concurso (na tela, "curso"),
-- materiais em PDF, pedidos e matrículas (só a matrícula dá acesso).

-- CreateEnum
CREATE TYPE "StatusPedido" AS ENUM ('PENDENTE', 'PAGO', 'CANCELADO');

-- AlterTable
ALTER TABLE "concursos" ADD COLUMN     "acessoMeses" SMALLINT,
ADD COLUMN     "precoCentavos" INTEGER;

-- CreateTable
CREATE TABLE "materiais" (
    "id" UUID NOT NULL,
    "concursoId" UUID NOT NULL,
    "disciplinaId" UUID,
    "titulo" TEXT NOT NULL,
    "arquivoChave" TEXT NOT NULL,
    "arquivoNome" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "ordem" SMALLINT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "materiais_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos" (
    "id" UUID NOT NULL,
    "numero" SERIAL NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "concursoId" UUID NOT NULL,
    "valorCentavos" INTEGER NOT NULL,
    "acessoMeses" SMALLINT,
    "status" "StatusPedido" NOT NULL DEFAULT 'PENDENTE',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pagoEm" TIMESTAMP(3),
    "canceladoEm" TIMESTAMP(3),
    "confirmadoPor" TEXT,

    CONSTRAINT "pedidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matriculas" (
    "usuarioId" TEXT NOT NULL,
    "concursoId" UUID NOT NULL,
    "inicioEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3),
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matriculas_pkey" PRIMARY KEY ("usuarioId","concursoId")
);

-- CreateIndex
CREATE UNIQUE INDEX "materiais_arquivoChave_key" ON "materiais"("arquivoChave");

-- CreateIndex
CREATE INDEX "materiais_concursoId_ordem_idx" ON "materiais"("concursoId", "ordem");

-- CreateIndex
CREATE INDEX "materiais_disciplinaId_idx" ON "materiais"("disciplinaId");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_numero_key" ON "pedidos"("numero");

-- CreateIndex
CREATE INDEX "pedidos_status_criadoEm_idx" ON "pedidos"("status", "criadoEm");

-- CreateIndex
CREATE INDEX "pedidos_usuarioId_criadoEm_idx" ON "pedidos"("usuarioId", "criadoEm");

-- CreateIndex
CREATE INDEX "pedidos_concursoId_idx" ON "pedidos"("concursoId");

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_um_pendente_key" ON "pedidos"("usuarioId", "concursoId") WHERE ("status" = 'PENDENTE');

-- CreateIndex
CREATE INDEX "matriculas_concursoId_idx" ON "matriculas"("concursoId");

-- AddForeignKey
ALTER TABLE "materiais" ADD CONSTRAINT "materiais_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "materiais" ADD CONSTRAINT "materiais_disciplinaId_fkey" FOREIGN KEY ("disciplinaId") REFERENCES "disciplinas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "matriculas_concursoId_fkey" FOREIGN KEY ("concursoId") REFERENCES "concursos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Escrito à mão: valores que nunca fazem sentido ficam barrados no banco também.
ALTER TABLE "concursos" ADD CONSTRAINT "concursos_preco_check" CHECK ("precoCentavos" IS NULL OR "precoCentavos" >= 0);
ALTER TABLE "concursos" ADD CONSTRAINT "concursos_acesso_check" CHECK ("acessoMeses" IS NULL OR "acessoMeses" BETWEEN 1 AND 120);
ALTER TABLE "pedidos" ADD CONSTRAINT "pedidos_valor_check" CHECK ("valorCentavos" >= 0);
