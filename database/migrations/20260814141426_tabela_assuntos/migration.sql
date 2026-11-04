-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "assuntoId" INTEGER;

-- CreateTable
CREATE TABLE "assuntos" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "nucleoId" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "assuntos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "assuntos_nome_key" ON "assuntos"("nome");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assuntoId_fkey" FOREIGN KEY ("assuntoId") REFERENCES "assuntos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assuntos" ADD CONSTRAINT "assuntos_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
