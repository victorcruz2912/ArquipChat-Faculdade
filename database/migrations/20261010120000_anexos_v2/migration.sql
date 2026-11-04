-- A tabela anexos e suas FKs já foram criadas pela migration de 2026-10-09.
-- Este passo adiciona somente a integridade XOR, evitando migrar as colunas duas vezes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'anexos_parent_xor'
      AND conrelid = 'anexos'::regclass
  ) THEN
    ALTER TABLE "anexos"
      ADD CONSTRAINT "anexos_parent_xor"
      CHECK (
        ("ticketId" IS NOT NULL AND "mensagemId" IS NULL)
        OR ("ticketId" IS NULL AND "mensagemId" IS NOT NULL)
      );
  END IF;
END
$$;
