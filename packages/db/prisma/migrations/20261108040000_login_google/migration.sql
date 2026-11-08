-- Login com Google: e-mail no vínculo, último login, nenhum token guardado, e
-- uma conta do provedor ligada a no máximo uma conta daqui.
UPDATE "contas" SET "accessToken" = NULL, "refreshToken" = NULL, "idToken" = NULL WHERE "providerId" <> 'credential';

-- AlterTable
ALTER TABLE "contas" ADD COLUMN     "emailVinculo" TEXT,
ADD COLUMN     "ultimoLoginEm" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "contas_providerId_accountId_key" ON "contas"("providerId", "accountId");
