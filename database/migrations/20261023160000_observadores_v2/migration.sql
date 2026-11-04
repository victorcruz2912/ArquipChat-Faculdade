-- Nenhuma concessão histórica comprova consentimento. Os vínculos antigos
-- ficam pendentes e NÃO dão acesso até o aceite do titular da conta.
CREATE TYPE "StatusConviteObservador" AS ENUM ('pendente', 'aceito', 'recusado');
ALTER TABLE "ticket_observadores"
 ADD COLUMN "status" "StatusConviteObservador" NOT NULL DEFAULT 'pendente',
 ADD COLUMN "respondidoEm" TIMESTAMPTZ,
 ADD COLUMN "convidadoPorId" INTEGER;
CREATE INDEX "ticket_observadores_usuarioId_status_idx"
 ON "ticket_observadores" ("usuarioId", "status");
DROP INDEX IF EXISTS "ticket_observadores_usuarioId_idx";
ALTER TABLE "ticket_observadores"
 ADD CONSTRAINT "ticket_observadores_convidadoPorId_fkey"
 FOREIGN KEY ("convidadoPorId") REFERENCES "usuarios"("id")
 ON DELETE SET NULL ON UPDATE CASCADE;
