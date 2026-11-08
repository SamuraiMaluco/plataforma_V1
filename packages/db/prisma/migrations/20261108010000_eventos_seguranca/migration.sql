-- Log de eventos de segurança (sem dados crus; retenção de 90 dias feita pelo app).

-- CreateEnum
CREATE TYPE "TipoEventoSeguranca" AS ENUM ('LOGIN_SUCESSO', 'LOGIN_FALHA', 'RATE_LIMIT_LOGIN', 'RATE_LIMIT', 'CADASTRO_SUCESSO', 'RESET_SENHA_SOLICITADO', 'RESET_SENHA_CONCLUIDO', 'RESET_SENHA_FALHOU', 'OAUTH_LOGIN_SUCESSO', 'OAUTH_LOGIN_FALHA', 'OAUTH_VINCULADO', 'OAUTH_DESVINCULADO', 'SENHA_ALTERADA', 'EMAIL_ALTERADO', 'SESSAO_REVOGADA');

-- CreateTable
CREATE TABLE "eventos_seguranca" (
    "id" UUID NOT NULL,
    "tipo" "TipoEventoSeguranca" NOT NULL,
    "usuarioId" TEXT,
    "chaveIp" TEXT,
    "chaveEmail" TEXT,
    "detalhe" TEXT,
    "navegador" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "eventos_seguranca_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "eventos_seguranca_criadoEm_idx" ON "eventos_seguranca"("criadoEm");

-- CreateIndex
CREATE INDEX "eventos_seguranca_usuarioId_criadoEm_idx" ON "eventos_seguranca"("usuarioId", "criadoEm");

-- CreateIndex
CREATE INDEX "eventos_seguranca_tipo_criadoEm_idx" ON "eventos_seguranca"("tipo", "criadoEm");

-- AddForeignKey
ALTER TABLE "eventos_seguranca" ADD CONSTRAINT "eventos_seguranca_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
