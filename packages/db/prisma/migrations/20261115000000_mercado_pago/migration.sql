-- Mercado Pago: estorno, ligação do pedido com o checkout e o pagamento, e o
-- registro das notificações recebidas (idempotência).

-- AlterEnum
ALTER TYPE "StatusPedido" ADD VALUE 'ESTORNADO';

-- AlterTable
ALTER TABLE "pedidos" ADD COLUMN     "estornadoEm" TIMESTAMP(3),
ADD COLUMN     "mpLinkPagamento" TEXT,
ADD COLUMN     "mpPagamentoId" TEXT,
ADD COLUMN     "mpPreferenciaExpiraEm" TIMESTAMP(3),
ADD COLUMN     "mpPreferenciaId" TEXT;

-- CreateTable
CREATE TABLE "eventos_pagamento" (
    "id" UUID NOT NULL,
    "provedor" TEXT NOT NULL,
    "eventoId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "recursoId" TEXT NOT NULL,
    "resultado" TEXT,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processadoEm" TIMESTAMP(3),

    CONSTRAINT "eventos_pagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pedidos_mpPagamentoId_key" ON "pedidos"("mpPagamentoId");

-- CreateIndex
CREATE UNIQUE INDEX "eventos_pagamento_provedor_eventoId_key" ON "eventos_pagamento"("provedor", "eventoId");

-- CreateIndex
CREATE INDEX "eventos_pagamento_recebidoEm_idx" ON "eventos_pagamento"("recebidoEm");
