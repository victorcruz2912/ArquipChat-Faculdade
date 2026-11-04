-- CreateEnum
CREATE TYPE "Canal" AS ENUM ('assincrono', 'tempo_real');

-- AlterTable
ALTER TABLE "mensagens" ADD COLUMN     "canal" "Canal" NOT NULL DEFAULT 'assincrono';

-- CreateTable
CREATE TABLE "ticket_observadores" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_observadores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ticket_observadores_usuarioId_idx" ON "ticket_observadores"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_observadores_ticketId_usuarioId_key" ON "ticket_observadores"("ticketId", "usuarioId");

-- AddForeignKey
ALTER TABLE "ticket_observadores" ADD CONSTRAINT "ticket_observadores_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_observadores" ADD CONSTRAINT "ticket_observadores_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
