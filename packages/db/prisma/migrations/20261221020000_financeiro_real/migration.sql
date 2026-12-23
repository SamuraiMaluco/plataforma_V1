-- Ciclo 4 (§31): números reais do Mercado Pago por pedido (taxa, líquido,
-- aprovação, liberação do dinheiro) e o tipo do estorno. Só acrescenta colunas
-- vazias: os pedidos antigos aparecem como "taxa não informada" até a próxima
-- conferência automática preencher. Rollback: DROP COLUMN das 5 colunas.
ALTER TABLE "pedidos"
  ADD COLUMN "mpTaxaCentavos" INTEGER,
  ADD COLUMN "mpLiquidoCentavos" INTEGER,
  ADD COLUMN "mpAprovadoEm" TIMESTAMP(3),
  ADD COLUMN "mpLiberacaoEm" TIMESTAMP(3),
  ADD COLUMN "estornoTipo" TEXT;
CREATE INDEX "pedidos_status_estornadoEm_idx" ON "pedidos"("status", "estornadoEm");
