-- Simulados do aluno: tentativas e respostas.

-- CreateTable
CREATE TABLE "tentativas" (
    "id" UUID NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "simuladoId" UUID NOT NULL,
    "iniciadaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prazo" TIMESTAMP(3),
    "finalizadaEm" TIMESTAMP(3),
    "acertos" SMALLINT,
    "total" SMALLINT,

    CONSTRAINT "tentativas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respostas_simulado" (
    "tentativaId" UUID NOT NULL,
    "questaoId" UUID NOT NULL,
    "letra" CHAR(1) NOT NULL,
    "correta" BOOLEAN,
    "atualizadaEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "respostas_simulado_pkey" PRIMARY KEY ("tentativaId","questaoId")
);

-- CreateIndex
CREATE INDEX "tentativas_usuarioId_simuladoId_idx" ON "tentativas"("usuarioId", "simuladoId");

-- CreateIndex
CREATE INDEX "tentativas_simuladoId_idx" ON "tentativas"("simuladoId");

-- CreateIndex
CREATE UNIQUE INDEX "tentativas_uma_em_andamento_key" ON "tentativas"("usuarioId", "simuladoId") WHERE ("finalizadaEm" IS NULL);

-- CreateIndex
CREATE INDEX "respostas_simulado_questaoId_idx" ON "respostas_simulado"("questaoId");

-- AddForeignKey
ALTER TABLE "tentativas" ADD CONSTRAINT "tentativas_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tentativas" ADD CONSTRAINT "tentativas_simuladoId_fkey" FOREIGN KEY ("simuladoId") REFERENCES "simulados"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respostas_simulado" ADD CONSTRAINT "respostas_simulado_tentativaId_fkey" FOREIGN KEY ("tentativaId") REFERENCES "tentativas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respostas_simulado" ADD CONSTRAINT "respostas_simulado_questaoId_fkey" FOREIGN KEY ("questaoId") REFERENCES "questoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
