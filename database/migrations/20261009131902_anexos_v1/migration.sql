-- AlterTable
ALTER TABLE "anexos" ADD COLUMN     "ticketId" INTEGER,
ALTER COLUMN "mensagemId" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "anexos_ticketId_idx" ON "anexos"("ticketId");

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
