-- Tokens só em hash. As sessões e verificações antigas tinham o token puro no
-- banco e não podem ser convertidas (o hash não volta ao token): são apagadas.
-- Efeito: todo mundo precisa entrar de novo uma vez.
DELETE FROM "sessoes";
DELETE FROM "verificacoes";

-- CreateEnum
CREATE TYPE "TipoTokenConta" AS ENUM ('REDEFINIR_SENHA', 'TROCAR_EMAIL');

-- CreateTable
CREATE TABLE "tokens_conta" (
    "id" UUID NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" "TipoTokenConta" NOT NULL,
    "hash" TEXT NOT NULL,
    "novoEmail" TEXT,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "usadoEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_conta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tokens_conta_hash_key" ON "tokens_conta"("hash");

-- CreateIndex
CREATE INDEX "tokens_conta_usuarioId_tipo_idx" ON "tokens_conta"("usuarioId", "tipo");

-- CreateIndex
CREATE INDEX "tokens_conta_expiraEm_idx" ON "tokens_conta"("expiraEm");

-- AddForeignKey
ALTER TABLE "tokens_conta" ADD CONSTRAINT "tokens_conta_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
