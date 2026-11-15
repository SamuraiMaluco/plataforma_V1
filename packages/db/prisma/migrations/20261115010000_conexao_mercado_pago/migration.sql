-- Conta do Mercado Pago conectada pelo painel (OAuth), com tokens cifrados.

-- AlterEnum
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PAGAMENTO_CONECTADO';
ALTER TYPE "TipoEventoSeguranca" ADD VALUE 'PAGAMENTO_DESCONECTADO';

-- CreateTable
CREATE TABLE "conexoes_pagamento" (
    "provedor" TEXT NOT NULL,
    "contaId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "modoTeste" BOOLEAN NOT NULL DEFAULT false,
    "conectadoPorId" TEXT,
    "conectadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conexoes_pagamento_pkey" PRIMARY KEY ("provedor")
);
