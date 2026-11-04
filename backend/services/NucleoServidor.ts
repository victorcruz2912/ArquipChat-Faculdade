import { prisma } from '../config/prisma.js';

import {
  travarEstruturaNucleo,
  travarEstruturaServidor,
  travarEstruturaServidores,
} from './Locks.js';

type PapelNucleoInput =
  | 'atendente'
  | 'titular'
  | 'suplente';

/**
 * Cria um vínculo Servidor <-> Núcleo.
 *
 * AC-025:
 * - serializa alterações estruturais do mesmo núcleo;
 * - garante no máximo 1 titular e 1 suplente.
 *
 * AC-027:
 * - núcleo precisa estar ativo;
 * - servidor precisa estar ativo;
 * - as validações acontecem depois dos locks.
 */
export async function vincularServidorAoNucleo(
  nucleoId: number,
  servidorId: number,
  papel: PapelNucleoInput
) {
  return prisma.$transaction(
    async (tx) => {
      /*
       * Ordem global:
       * 1. núcleo
       * 2. servidor(es)
       */
      await travarEstruturaNucleo(
        tx,
        nucleoId
      );

      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const [nucleo, servidor] =
        await Promise.all([
          tx.nucleo.findUnique({
            where: {
              id: nucleoId,
            },
            select: {
              id: true,
              ativo: true,
            },
          }),

          tx.servidor.findUnique({
            where: {
              id: servidorId,
            },
            select: {
              id: true,
              ativo: true,
            },
          }),
        ]);

      if (!nucleo) {
        return {
          ok: false as const,
          motivo:
            'nucleo_inexistente' as const,
        };
      }

      if (!nucleo.ativo) {
        return {
          ok: false as const,
          motivo:
            'nucleo_inativo' as const,
        };
      }

      if (!servidor) {
        return {
          ok: false as const,
          motivo:
            'servidor_inexistente' as const,
        };
      }

      if (!servidor.ativo) {
        return {
          ok: false as const,
          motivo:
            'servidor_inativo' as const,
        };
      }

      if (
        papel === 'titular' ||
        papel === 'suplente'
      ) {
        const existente =
          await tx.nucleoServidor.findFirst({
            where: {
              nucleoId,
              papel,
            },
            select: {
              id: true,
            },
          });

        if (existente) {
          return {
            ok: false as const,
            motivo:
              'papel_ocupado' as const,
          };
        }
      }

      const vinculo =
        await tx.nucleoServidor.create({
          data: {
            nucleoId,
            servidorId,
            papel,
          },
          include: {
            nucleo: {
              select: {
                id: true,
                sigla: true,
                nome: true,
                ativo: true,
              },
            },
            servidor: {
              include: {
                usuario: {
                  omit: {
                    senha: true,
                  },
                },
              },
            },
          },
        });

      return {
        ok: true as const,
        vinculo,
      };
    }
  );
}

/**
 * Altera o papel de um servidor já vinculado.
 *
 * AC-025:
 * - evita titular/suplente duplicados mesmo sob concorrência.
 *
 * AC-026:
 * - titular não pode ser rebaixado diretamente;
 * - troca de titular usa transferirTitularidadeNoNucleo().
 *
 * AC-027:
 * - núcleo e servidor precisam continuar ativos.
 */
export async function alterarPapelNoNucleo(
  nucleoId: number,
  servidorId: number,
  papel: PapelNucleoInput
) {
  return prisma.$transaction(
    async (tx) => {
      await travarEstruturaNucleo(
        tx,
        nucleoId
      );

      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const vinculo =
        await tx.nucleoServidor.findUnique({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId,
            },
          },
          include: {
            nucleo: {
              select: {
                id: true,
                ativo: true,
              },
            },
            servidor: {
              include: {
                usuario: {
                  omit: {
                    senha: true,
                  },
                },
              },
            },
          },
        });

      if (!vinculo) {
        return {
          ok: false as const,
          motivo:
            'vinculo_inexistente' as const,
        };
      }

      if (!vinculo.nucleo.ativo) {
        return {
          ok: false as const,
          motivo:
            'nucleo_inativo' as const,
        };
      }

      if (!vinculo.servidor.ativo) {
        return {
          ok: false as const,
          motivo:
            'servidor_inativo' as const,
        };
      }

      /*
       * Operação idempotente.
       */
      if (vinculo.papel === papel) {
        return {
          ok: true as const,
          vinculo,
        };
      }

      /*
       * AC-026:
       * titular -> atendente/suplente deixaria o núcleo
       * sem titular entre duas operações independentes.
       */
      if (
        vinculo.papel === 'titular' &&
        papel !== 'titular'
      ) {
        return {
          ok: false as const,
          motivo: 'titular_nao_pode_ser_rebaixado' as const,
        };
      }

      if (
        papel === 'titular' ||
        papel === 'suplente'
      ) {
        const existente =
          await tx.nucleoServidor.findFirst({
            where: {
              nucleoId,
              papel,
              servidorId: {
                not: servidorId,
              },
            },
            select: {
              id: true,
            },
          });

        if (existente) {
          return {
            ok: false as const,
            motivo:
              'papel_ocupado' as const,
          };
        }
      }

      const atualizado =
        await tx.nucleoServidor.update({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId,
            },
          },
          data: {
            papel,
          },
          include: {
            nucleo: {
              select: {
                id: true,
                sigla: true,
                nome: true,
                ativo: true,
              },
            },
            servidor: {
              include: {
                usuario: {
                  omit: {
                    senha: true,
                  },
                },
              },
            },
          },
        });

      return {
        ok: true as const,
        vinculo: atualizado,
      };
    }
  );
}

/**
 * AC-026:
 * transfere a titularidade numa única transaction.
 *
 * Estado final:
 * - titular anterior -> atendente;
 * - novo titular     -> titular.
 *
 * AC-027:
 * - núcleo precisa estar ativo;
 * - novo titular precisa estar vinculado e ativo;
 * - a atividade do novo titular é revalidada após os locks.
 */
export async function transferirTitularidadeNoNucleo(
  nucleoId: number,
  novoTitularServidorId: number
) {
  return prisma.$transaction(
    async (tx) => {
      await travarEstruturaNucleo(
        tx,
        nucleoId
      );

      const nucleo =
        await tx.nucleo.findUnique({
          where: {
            id: nucleoId,
          },
          select: {
            id: true,
            ativo: true,
          },
        });

      if (!nucleo) {
        return {
          ok: false as const,
          motivo:
            'nucleo_inexistente' as const,
        };
      }

      if (!nucleo.ativo) {
        return {
          ok: false as const,
          motivo:
            'nucleo_inativo' as const,
        };
      }

      const titularAtual =
        await tx.nucleoServidor.findFirst({
          where: {
            nucleoId,
            papel: 'titular',
          },
          select: {
            id: true,
            servidorId: true,
            papel: true,
          },
        });

      if (!titularAtual) {
        return {
          ok: false as const,
          motivo:
            'sem_titular_atual' as const,
        };
      }

      /*
       * Trava os servidores sempre na mesma ordem.
       * Isso coordena transferência x desativação.
       */
      await travarEstruturaServidores(
        tx,
        [
          titularAtual.servidorId,
          novoTitularServidorId,
        ]
      );

      /*
       * Releitura depois dos locks de servidor.
       */
      const novoTitular =
        await tx.nucleoServidor.findUnique({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId:
                novoTitularServidorId,
            },
          },
          include: {
            servidor: {
              select: {
                id: true,
                ativo: true,
              },
            },
          },
        });

      if (!novoTitular) {
        return {
          ok: false as const,
          motivo: 'novo_titular_nao_vinculado' as const,
        };
      }

      if (!novoTitular.servidor.ativo) {
        return {
          ok: false as const,
          motivo: 'novo_titular_inativo' as const,
        };
      }

      /*
       * Idempotência só depois de confirmar que
       * o titular atual continua operacional.
       */
      if (
        titularAtual.servidorId ===
        novoTitularServidorId
      ) {
        return {
          ok: true as const,
          titularAnterior:
            titularAtual,
          novoTitular,
        };
      }

      /*
       * Se o novo titular era suplente, liberamos
       * a vaga de suplência dentro da mesma transaction.
       */
      if (
        novoTitular.papel === 'suplente'
      ) {
        await tx.nucleoServidor.update({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId:
                novoTitularServidorId,
            },
          },
          data: {
            papel: 'atendente',
          },
        });
      }

      const titularAnteriorAtualizado =
        await tx.nucleoServidor.update({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId:
                titularAtual.servidorId,
            },
          },
          data: {
            papel: 'atendente',
          },
        });

      const novoTitularAtualizado =
        await tx.nucleoServidor.update({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId:
                novoTitularServidorId,
            },
          },
          data: {
            papel: 'titular',
          },
          include: {
            nucleo: {
              select: {
                id: true,
                sigla: true,
                nome: true,
              },
            },
            servidor: {
              include: {
                usuario: {
                  omit: {
                    senha: true,
                  },
                },
              },
            },
          },
        });

      return {
        ok: true as const,
        titularAnterior:
          titularAnteriorAtualizado,
        novoTitular:
          novoTitularAtualizado,
      };
    }
  );
}

/**
 * Remove um servidor da equipe.
 *
 * AC-026:
 * - titular não pode ser removido diretamente.
 *
 * AC-027:
 * - desvincular continua permitido para limpeza,
 *   mesmo se servidor/núcleo estiver inativo.
 */
export async function desvincularServidorDoNucleo(
  nucleoId: number,
  servidorId: number
) {
  return prisma.$transaction(
    async (tx) => {
      await travarEstruturaNucleo(
        tx,
        nucleoId
      );

      /*
       * Não bloqueamos a limpeza de vínculo inativo,
       * mas coordenamos com desativação do servidor.
       */
      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const vinculo =
        await tx.nucleoServidor.findUnique({
          where: {
            nucleoId_servidorId: {
              nucleoId,
              servidorId,
            },
          },
        });

      if (!vinculo) {
        return {
          ok: false as const,
          motivo:
            'vinculo_inexistente' as const,
        };
      }

      if (
        vinculo.papel === 'titular'
      ) {
        return {
          ok: false as const,
          motivo: 'titular_nao_pode_ser_desvinculado' as const,
        };
      }

      const ticketsAtivos =
        await tx.ticket.count({
          where: {
            nucleoId,
            servidorId,
            status: {
              notIn: [
                'encerrado',
                'cancelado',
              ],
            },
          },
        });

      if (ticketsAtivos > 0) {
        return {
          ok: false as const,
          motivo:
            'tickets_ativos' as const,
          ticketsAtivos,
        };
      }

      await tx.nucleoServidor.delete({
        where: {
          nucleoId_servidorId: {
            nucleoId,
            servidorId,
          },
        },
      });

      return {
        ok: true as const,
      };
    }
  );
}
