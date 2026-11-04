-- AlterEnum
ALTER TYPE "StatusSessaoTempoReal" ADD VALUE 'expirada';

-- DropIndex
DROP INDEX "sessoes_tempo_real_status_idx";

-- AlterTable
ALTER TABLE "sessoes_tempo_real" ADD COLUMN     "expiraEm" TIMESTAMPTZ;

-- CreateIndex
CREATE INDEX "sessoes_tempo_real_status_expiraEm_idx" ON "sessoes_tempo_real"("status", "expiraEm");
