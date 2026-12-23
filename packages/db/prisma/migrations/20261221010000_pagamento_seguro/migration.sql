-- Ciclo 3 (§24 a §28): conta recebedora por pedido, histórico de conexões,
-- ocorrências financeiras persistentes e controle da reconciliação.
-- Só acrescenta; a conexão atual vira a "ativa". Rollback: DA-04 em docs/decisoes-arquiteturais.md.

-- Conexões: chave própria, histórico (nunca apagar), uma ativa por provedor.
ALTER TABLE "conexoes_pagamento" DROP CONSTRAINT "conexoes_pagamento_pkey";
ALTER TABLE "conexoes_pagamento"
  ADD COLUMN "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN "ativa" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "desconectadoEm" TIMESTAMP(3),
  ADD COLUMN "desconectadoPorId" TEXT;
ALTER TABLE "conexoes_pagamento" ADD CONSTRAINT "conexoes_pagamento_pkey" PRIMARY KEY ("id");
ALTER TABLE "conexoes_pagamento" ALTER COLUMN "id" DROP DEFAULT;
CREATE UNIQUE INDEX "conexoes_pagamento_provedor_contaId_key" ON "conexoes_pagamento"("provedor", "contaId");
CREATE UNIQUE INDEX "conexoes_pagamento_uma_ativa_key" ON "conexoes_pagamento"("provedor") WHERE ("ativa" = true);

-- Pedidos: conta que recebe e estado da conferência.
ALTER TABLE "pedidos"
  ADD COLUMN "mpContaId" TEXT,
  ADD COLUMN "mpConferidoEm" TIMESTAMP(3),
  ADD COLUMN "mpFalhasConferencia" SMALLINT NOT NULL DEFAULT 0;
CREATE INDEX "pedidos_status_mpConferidoEm_idx" ON "pedidos"("status", "mpConferidoEm");
-- Pedidos que já abriram checkout ficam com a conta ativa de hoje (a única que existia).
UPDATE "pedidos" p SET "mpContaId" = c."contaId"
FROM "conexoes_pagamento" c
WHERE c."provedor" = 'mercadopago' AND c."ativa" = true AND p."mpPreferenciaId" IS NOT NULL AND p."mpContaId" IS NULL;

-- Ocorrências.
CREATE TYPE "TipoOcorrenciaPagamento" AS ENUM ('VALOR_DIVERGENTE', 'MOEDA_DIVERGENTE', 'CONTA_DIVERGENTE', 'AMBIENTE_DIVERGENTE', 'PAGAMENTO_DUPLICADO', 'ESTORNO_DE_OUTRO_PAGAMENTO', 'CONFERENCIA_FALHANDO');
CREATE TABLE "ocorrencias_pagamento" (
    "id" UUID NOT NULL,
    "tipo" "TipoOcorrenciaPagamento" NOT NULL,
    "pedidoId" UUID,
    "referencia" TEXT NOT NULL,
    "detalhe" TEXT,
    "criadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvidaEm" TIMESTAMP(3),
    "resolvidaPorId" TEXT,
    CONSTRAINT "ocorrencias_pagamento_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ocorrencias_pagamento_tipo_referencia_key" ON "ocorrencias_pagamento"("tipo", "referencia");
CREATE INDEX "ocorrencias_pagamento_resolvidaEm_criadaEm_idx" ON "ocorrencias_pagamento"("resolvidaEm", "criadaEm");
ALTER TABLE "ocorrencias_pagamento" ADD CONSTRAINT "ocorrencias_pagamento_pedidoId_fkey" FOREIGN KEY ("pedidoId") REFERENCES "pedidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Tarefas agendadas.
CREATE TABLE "tarefas" (
    "nome" TEXT NOT NULL,
    "travadaAte" TIMESTAMP(3),
    "ultimoInicioEm" TIMESTAMP(3),
    "ultimoFimEm" TIMESTAMP(3),
    "ultimoResumo" TEXT,
    "ultimaFalhaEm" TIMESTAMP(3),
    CONSTRAINT "tarefas_pkey" PRIMARY KEY ("nome")
);
