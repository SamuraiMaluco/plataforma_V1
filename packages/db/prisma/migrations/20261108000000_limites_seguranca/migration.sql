-- Limite de tentativas próprio (chaves em HMAC, sem IP nem e-mail crus). Substitui
-- o limite embutido do Better Auth, que guardava o IP cru e, sem IP confiável
-- atrás do proxy, juntava todo mundo num contador só.

-- DropTable
DROP TABLE "limites_requisicao";

-- CreateTable
CREATE TABLE "limites_seguranca" (
    "chave" TEXT NOT NULL,
    "contagem" INTEGER NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "limites_seguranca_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "limites_seguranca_expiraEm_idx" ON "limites_seguranca"("expiraEm");
