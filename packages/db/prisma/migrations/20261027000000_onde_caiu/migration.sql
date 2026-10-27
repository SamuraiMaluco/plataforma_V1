-- Banca e órgão saem: a origem da questão vira um texto livre, "onde caiu".

-- AlterTable
ALTER TABLE "questoes" ADD COLUMN     "ondeCaiu" TEXT;

-- Escrito à mão: monta o texto a partir da origem antiga antes de apagar
-- banca, órgão e ano. Ex.: "CEBRASPE · PF · 2021", "FGV · TJSP-SP".
UPDATE "questoes" q
SET "ondeCaiu" = NULLIF(concat_ws(' · ',
    b."sigla",
    CASE WHEN o."sigla" IS NULL THEN NULL WHEN o."uf" IS NULL THEN o."sigla" ELSE o."sigla" || '-' || o."uf" END,
    q."ano"::text
  ), '')
FROM "questoes" q2
LEFT JOIN "bancas" b ON b."id" = q2."bancaId"
LEFT JOIN "orgaos" o ON o."id" = q2."orgaoId"
WHERE q2."id" = q."id" AND (q2."bancaId" IS NOT NULL OR q2."orgaoId" IS NOT NULL OR q2."ano" IS NOT NULL);

-- DropForeignKey
ALTER TABLE "questoes" DROP CONSTRAINT "questoes_bancaId_fkey";

-- DropForeignKey
ALTER TABLE "questoes" DROP CONSTRAINT "questoes_orgaoId_fkey";

-- DropIndex
DROP INDEX "questoes_bancaId_idx";

-- DropIndex
DROP INDEX "questoes_orgaoId_idx";

-- AlterTable
ALTER TABLE "questoes" DROP COLUMN "ano",
DROP COLUMN "bancaId",
DROP COLUMN "orgaoId";

-- DropTable
DROP TABLE "bancas";

-- DropTable
DROP TABLE "orgaos";

-- DropEnum
DROP TYPE "Esfera";
