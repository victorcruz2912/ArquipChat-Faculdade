-- DropIndex
DROP INDEX "sessoes_tempo_real_status_expiraEm_idx";

-- CreateIndex
CREATE INDEX "sessoes_tempo_real_status_idx" ON "sessoes_tempo_real"("status");
