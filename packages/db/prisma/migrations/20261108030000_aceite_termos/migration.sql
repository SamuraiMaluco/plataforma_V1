-- Aceite versionado dos Termos de uso. Contas existentes ficam sem aceite e
-- confirmam na próxima vez que entrarem.

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "termosAceitosEm" TIMESTAMP(3),
ADD COLUMN     "termosVersaoAceita" TEXT;
