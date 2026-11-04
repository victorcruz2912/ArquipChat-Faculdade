import { prisma } from '../config/prisma.js';

import {
  validarNumeroExterno,
} from './ReferenciaExterna.js';

import type {
  AnexoTemporarioValidado,
} from './Anexo.js';

import {
  apagarAnexoPorChave,
  criarDestinoAnexoSolicitacao,
  moverArquivoParaDestino,
} from './Storage.js';

interface CriarTicketInput {
  titulo: string;
  assuntoId: number;
  descricao: string;

  referenciaExterna?: {
    numeroExterno: string;
  };
}

type ResultadoCriacao =
  | {
      ok: false;
      status: 400 | 404 | 409;
      erro: string;
    }
  | {
      ok: true;
      ticket: any;
    };

/**
 * Criação centralizada do ticket.
 *
 * Fonte da verdade:
 * - usuarioId: token;
 * - nucleoId: Assunto;
 * - prioridade: Assunto.prioridadePadrao;
 * - status: derivado de nucleoId;
 * - sistema da referência externa: Assunto.sistemaExterno.
 *
 * Ticket + ReferenciaExterna + Anexo(ticketId) são persistidos na
 * mesma transaction. O filesystem é compensado se a transaction falhar.
 */
export async function criarTicketComContexto(
  usuarioId: number,
  dados: CriarTicketInput,
  anexosValidados:
    AnexoTemporarioValidado[] = []
): Promise<ResultadoCriacao> {
  const assunto =
    await prisma.assunto.findUnique({
      where: {
        id:
          dados.assuntoId,
      },

      select: {
        id: true,
        nome: true,
        ativo: true,
        nucleoId: true,
        prioridadePadrao: true,
        sistemaExterno: true,

        nucleo: {
          select: {
            id: true,
            sigla: true,
            nome: true,
            ativo: true,
          },
        },
      },
    });

  if (
    !assunto ||
    !assunto.ativo
  ) {
    return {
      ok: false,
      status: 404,
      erro:
        'Assunto não encontrado ou inativo.',
    };
  }

  const nucleoId =
    assunto.nucleo?.ativo
      ? assunto.nucleoId
      : null;

  const status =
    nucleoId
      ? 'aberto'
      : 'em_analise';

  let referencia:
    | {
        sistemaExterno:
          NonNullable<
            typeof assunto.sistemaExterno
          >;
        numeroExterno: string;
      }
    | undefined;

  if (
    assunto.sistemaExterno
  ) {
    const numero =
      dados.referenciaExterna
        ?.numeroExterno;

    if (!numero) {
      return {
        ok: false,
        status: 400,
        erro:
          'Este assunto exige uma referência externa.',
      };
    }

    const validacao =
      validarNumeroExterno(
        assunto.sistemaExterno,
        numero
      );

    if (
      validacao.ok ===
      false
    ) {
      return {
        ok: false,
        status: 400,
        erro:
          validacao.erro,
      };
    }

    referencia = {
      sistemaExterno:
        assunto.sistemaExterno,
      numeroExterno:
        validacao.numeroExterno,
    };

  } else if (
    dados.referenciaExterna
      ?.numeroExterno
  ) {
    return {
      ok: false,
      status: 400,
      erro:
        'Este assunto não aceita referência externa na abertura.',
    };
  }

  const chavesMovidas:
    string[] = [];

  try {
    const ticket =
      await prisma.$transaction(
        async (tx) => {
          const criado =
            await tx.ticket.create({
              data: {
                titulo:
                  dados.titulo,
                descricao:
                  dados.descricao,
                usuarioId,
                assuntoId:
                  assunto.id,
                nucleoId,
                status,
                prioridade:
                  assunto.prioridadePadrao,
              },
            });

          if (referencia) {
            await tx.referenciaExterna.create({
              data: {
                ticketId:
                  criado.id,
                sistemaExterno:
                  referencia.sistemaExterno,
                numeroExterno:
                  referencia.numeroExterno,
              },
            });
          }

          for (
            const anexo of
            anexosValidados
          ) {
            const destino =
              criarDestinoAnexoSolicitacao(
                criado.id,
                anexo.extensao
              );

            await moverArquivoParaDestino(
              anexo.arquivo.path,
              destino
            );

            chavesMovidas.push(
              destino.chave
            );

            await tx.anexo.create({
              data: {
                ticketId:
                  criado.id,
                nomeArquivo:
                  anexo.nomeArquivo,
                caminho:
                  destino.chave,
                tipoMime:
                  anexo.tipoMime,
                tamanho:
                  anexo.tamanho,
              },
            });
          }

          return tx.ticket.findUnique({
            where: {
              id:
                criado.id,
            },

            include: {
              assunto: {
                select: {
                  id: true,
                  nome: true,
                  sistemaExterno: true,
                },
              },

              nucleo: {
                select: {
                  id: true,
                  sigla: true,
                  nome: true,
                },
              },

              referenciasExternas:
                true,

              anexos: {
                select: {
                  id: true,
                  nomeArquivo: true,
                  tipoMime: true,
                  tamanho: true,
                  criadoEm: true,
                },

                orderBy: {
                  criadoEm:
                    'asc',
                },
              },
            },
          });
        }
      );

    return {
      ok: true,
      ticket,
    };

  } catch (erro) {
    const compensacoes =
      await Promise.allSettled(
        chavesMovidas.map(
          apagarAnexoPorChave
        )
      );

    for (
      const resultado of
      compensacoes
    ) {
      if (
        resultado.status ===
        'rejected'
      ) {
        console.error(
          'Falha ao compensar documento da solicitação:',
          resultado.reason
        );
      }
    }

    throw erro;
  }
}
