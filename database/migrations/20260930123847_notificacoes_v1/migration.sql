/*
  Warnings:

  - You are about to alter the column `conteudo` on the `notificacoes` table. The data in that column could be lost. The data in that column will be cast from `Text` to `VarChar(500)`.
  - Added the required column `titulo` to the `notificacoes` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "notificacoes" ADD COLUMN     "expiraEm" TIMESTAMPTZ,
ADD COLUMN     "ticketId" INTEGER,
ADD COLUMN     "titulo" VARCHAR(120) NOT NULL,
ALTER COLUMN "conteudo" SET DATA TYPE VARCHAR(500);

-- CreateIndex
CREATE INDEX "notificacoes_usuarioId_criadoEm_idx" ON "notificacoes"("usuarioId", "criadoEm");

-- CreateIndex
CREATE INDEX "notificacoes_usuarioId_expiraEm_idx" ON "notificacoes"("usuarioId", "expiraEm");

-- CreateIndex
CREATE INDEX "notificacoes_ticketId_idx" ON "notificacoes"("ticketId");

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
