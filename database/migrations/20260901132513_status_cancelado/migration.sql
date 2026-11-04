-- AlterEnum
ALTER TYPE "EncerradoPor" ADD VALUE 'admin';

-- AlterEnum
ALTER TYPE "StatusTicket" ADD VALUE 'cancelado';

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "canceladoEm" TIMESTAMPTZ;
