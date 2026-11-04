-- CreateEnum
CREATE TYPE "StatusSessaoTempoReal" AS ENUM ('solicitada', 'ativa', 'recusada', 'encerrada');

-- CreateTable
CREATE TABLE "sessoes_tempo_real" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "solicitadoPorId" INTEGER NOT NULL,
    "aceitaPorId" INTEGER,
    "status" "StatusSessaoTempoReal" NOT NULL DEFAULT 'solicitada',
    "solicitadaEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "aceitaEm" TIMESTAMPTZ,
    "encerradaEm" TIMESTAMPTZ,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sessoes_tempo_real_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "sessoes_tempo_real_ticketId_idx" ON "sessoes_tempo_real"("ticketId");

-- CreateIndex
CREATE INDEX "sessoes_tempo_real_status_idx" ON "sessoes_tempo_real"("status");

-- AddForeignKey
ALTER TABLE "sessoes_tempo_real" ADD CONSTRAINT "sessoes_tempo_real_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_tempo_real" ADD CONSTRAINT "sessoes_tempo_real_solicitadoPorId_fkey" FOREIGN KEY ("solicitadoPorId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessoes_tempo_real" ADD CONSTRAINT "sessoes_tempo_real_aceitaPorId_fkey" FOREIGN KEY ("aceitaPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
