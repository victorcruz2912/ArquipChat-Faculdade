-- CreateEnum
CREATE TYPE "Nivel" AS ENUM ('usuario', 'servidor', 'admin');

-- CreateEnum
CREATE TYPE "StatusConta" AS ENUM ('ativa', 'bloqueada');

-- CreateEnum
CREATE TYPE "PapelNucleo" AS ENUM ('atendente', 'titular', 'suplente');

-- CreateEnum
CREATE TYPE "Disponibilidade" AS ENUM ('disponivel', 'ocupado', 'ausente');

-- CreateEnum
CREATE TYPE "StatusTicket" AS ENUM ('em_analise', 'aberto', 'em_atendimento', 'respondido', 'pendente', 'encerrado');

-- CreateEnum
CREATE TYPE "EncerradoPor" AS ENUM ('servidor', 'usuario', 'automatico');

-- CreateEnum
CREATE TYPE "TipoRemetente" AS ENUM ('usuario', 'servidor', 'sistema');

-- CreateEnum
CREATE TYPE "StatusTriagem" AS ENUM ('em_andamento', 'resolvida_no_bot', 'abandonada', 'escalada', 'promovida');

-- CreateEnum
CREATE TYPE "SistemaExterno" AS ENUM ('SEI', 'SIMPROC', 'CAC', 'SIP', 'DIARIO_OFICIAL');

-- CreateEnum
CREATE TYPE "PrioridadeTicket" AS ENUM ('baixa', 'media', 'alta', 'urgente');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "senha" TEXT NOT NULL,
    "emailVerificadoEm" TIMESTAMPTZ,
    "afiliacao" VARCHAR(100),
    "nivel" "Nivel" NOT NULL DEFAULT 'usuario',
    "statusConta" "StatusConta" NOT NULL DEFAULT 'ativa',
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nucleos" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "sigla" VARCHAR(50) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "nucleos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "servidores" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "cargo" VARCHAR(100) NOT NULL,
    "matricula" VARCHAR(50),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "disponibilidade" "Disponibilidade" NOT NULL DEFAULT 'ausente',
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "servidores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nucleo_servidor" (
    "id" SERIAL NOT NULL,
    "nucleoId" INTEGER NOT NULL,
    "servidorId" INTEGER NOT NULL,
    "papel" "PapelNucleo" NOT NULL DEFAULT 'atendente',
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "nucleo_servidor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "nucleoId" INTEGER,
    "servidorId" INTEGER,
    "titulo" VARCHAR(100) NOT NULL,
    "descricao" TEXT,
    "status" "StatusTicket" NOT NULL DEFAULT 'em_analise',
    "prioridade" "PrioridadeTicket" NOT NULL DEFAULT 'media',
    "encerradoEm" TIMESTAMPTZ,
    "encerradoPor" "EncerradoPor",
    "ticketReferenciaId" INTEGER,
    "solicitacaoTempoRealEm" TIMESTAMPTZ,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensagens" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "usuarioId" INTEGER,
    "conteudo" TEXT NOT NULL,
    "tipoRemetente" "TipoRemetente" NOT NULL,
    "vistoEm" TIMESTAMPTZ,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "mensagens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respostas_rapidas" (
    "id" SERIAL NOT NULL,
    "nucleoId" INTEGER NOT NULL,
    "pergunta" TEXT NOT NULL,
    "resposta" TEXT NOT NULL,
    "palavrasChave" JSONB,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "respostas_rapidas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "triagens" (
    "id" SERIAL NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "nucleoId" INTEGER,
    "caminho" JSONB,
    "status" "StatusTriagem" NOT NULL DEFAULT 'em_andamento',
    "ultimaAtividadeEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "usuarioId" INTEGER,
    "ticketId" INTEGER,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "triagens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_servidor" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "servidorId" INTEGER NOT NULL,
    "entrouEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saiuEm" TIMESTAMPTZ,
    "motivoSaida" TEXT,

    CONSTRAINT "ticket_servidor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_nucleo" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "nucleoId" INTEGER NOT NULL,
    "entrouEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "saiuEm" TIMESTAMPTZ,
    "motivo" TEXT,

    CONSTRAINT "ticket_nucleo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "afastamentos" (
    "id" SERIAL NOT NULL,
    "servidorId" INTEGER NOT NULL,
    "inicio" TIMESTAMPTZ NOT NULL,
    "fim" TIMESTAMPTZ NOT NULL,
    "tipo" TEXT,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "afastamentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anexos" (
    "id" SERIAL NOT NULL,
    "mensagemId" INTEGER NOT NULL,
    "nomeArquivo" VARCHAR(255) NOT NULL,
    "caminho" TEXT NOT NULL,
    "tipoMime" VARCHAR(100) NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anexos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referencias_externas" (
    "id" SERIAL NOT NULL,
    "ticketId" INTEGER NOT NULL,
    "sistemaExterno" "SistemaExterno" NOT NULL,
    "numeroExterno" VARCHAR(100) NOT NULL,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referencias_externas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacoes" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tipo" VARCHAR(50) NOT NULL,
    "conteudo" TEXT NOT NULL,
    "lidaEm" TIMESTAMPTZ,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificacoes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE UNIQUE INDEX "nucleos_sigla_key" ON "nucleos"("sigla");

-- CreateIndex
CREATE UNIQUE INDEX "nucleos_email_key" ON "nucleos"("email");

-- CreateIndex
CREATE UNIQUE INDEX "servidores_usuarioId_key" ON "servidores"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "servidores_matricula_key" ON "servidores"("matricula");

-- CreateIndex
CREATE INDEX "nucleo_servidor_servidorId_idx" ON "nucleo_servidor"("servidorId");

-- CreateIndex
CREATE UNIQUE INDEX "nucleo_servidor_nucleoId_servidorId_key" ON "nucleo_servidor"("nucleoId", "servidorId");

-- CreateIndex
CREATE INDEX "tickets_nucleoId_status_idx" ON "tickets"("nucleoId", "status");

-- CreateIndex
CREATE INDEX "tickets_servidorId_idx" ON "tickets"("servidorId");

-- CreateIndex
CREATE INDEX "tickets_usuarioId_idx" ON "tickets"("usuarioId");

-- CreateIndex
CREATE INDEX "tickets_status_idx" ON "tickets"("status");

-- CreateIndex
CREATE INDEX "mensagens_ticketId_idx" ON "mensagens"("ticketId");

-- CreateIndex
CREATE INDEX "mensagens_usuarioId_idx" ON "mensagens"("usuarioId");

-- CreateIndex
CREATE INDEX "respostas_rapidas_nucleoId_idx" ON "respostas_rapidas"("nucleoId");

-- CreateIndex
CREATE UNIQUE INDEX "triagens_sessionToken_key" ON "triagens"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "triagens_ticketId_key" ON "triagens"("ticketId");

-- CreateIndex
CREATE INDEX "triagens_status_idx" ON "triagens"("status");

-- CreateIndex
CREATE INDEX "triagens_nucleoId_idx" ON "triagens"("nucleoId");

-- CreateIndex
CREATE INDEX "ticket_servidor_ticketId_idx" ON "ticket_servidor"("ticketId");

-- CreateIndex
CREATE INDEX "ticket_servidor_servidorId_idx" ON "ticket_servidor"("servidorId");

-- CreateIndex
CREATE INDEX "ticket_nucleo_ticketId_idx" ON "ticket_nucleo"("ticketId");

-- CreateIndex
CREATE INDEX "ticket_nucleo_nucleoId_idx" ON "ticket_nucleo"("nucleoId");

-- CreateIndex
CREATE INDEX "afastamentos_servidorId_idx" ON "afastamentos"("servidorId");

-- CreateIndex
CREATE INDEX "anexos_mensagemId_idx" ON "anexos"("mensagemId");

-- CreateIndex
CREATE INDEX "referencias_externas_ticketId_idx" ON "referencias_externas"("ticketId");

-- CreateIndex
CREATE INDEX "notificacoes_usuarioId_lidaEm_idx" ON "notificacoes"("usuarioId", "lidaEm");

-- AddForeignKey
ALTER TABLE "servidores" ADD CONSTRAINT "servidores_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nucleo_servidor" ADD CONSTRAINT "nucleo_servidor_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nucleo_servidor" ADD CONSTRAINT "nucleo_servidor_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_ticketReferenciaId_fkey" FOREIGN KEY ("ticketReferenciaId") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensagens" ADD CONSTRAINT "mensagens_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "respostas_rapidas" ADD CONSTRAINT "respostas_rapidas_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "triagens" ADD CONSTRAINT "triagens_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "triagens" ADD CONSTRAINT "triagens_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "triagens" ADD CONSTRAINT "triagens_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_servidor" ADD CONSTRAINT "ticket_servidor_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_servidor" ADD CONSTRAINT "ticket_servidor_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_nucleo" ADD CONSTRAINT "ticket_nucleo_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_nucleo" ADD CONSTRAINT "ticket_nucleo_nucleoId_fkey" FOREIGN KEY ("nucleoId") REFERENCES "nucleos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afastamentos" ADD CONSTRAINT "afastamentos_servidorId_fkey" FOREIGN KEY ("servidorId") REFERENCES "servidores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_mensagemId_fkey" FOREIGN KEY ("mensagemId") REFERENCES "mensagens"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referencias_externas" ADD CONSTRAINT "referencias_externas_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificacoes" ADD CONSTRAINT "notificacoes_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
