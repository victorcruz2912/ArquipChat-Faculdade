import { prisma } from '../config/prisma.js';

import {
  travarEstruturaServidor,
} from './Locks.js';

interface DadosAfastamento {
  inicio: Date;
  fim: Date;
  tipo?: string | null;
}

interface AfastamentoPersistido {
  id: number;
  servidorId: number;
  inicio: Date;
  fim: Date;
  tipo: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

type ResultadoCriacao =
  | {
      ok: false;
      motivo:
        | 'servidor_inexistente'
        | 'servidor_inativo'
        | 'periodo_sobreposto';
    }
  | {
      ok: true;
      afastamento: AfastamentoPersistido;
    };

type ResultadoAtualizacao =
  | {
      ok: false;
      motivo:
        | 'servidor_inexistente'
        | 'servidor_inativo'
        | 'afastamento_inexistente'
        | 'periodo_sobreposto';
    }
  | {
      ok: true;
      afastamento: AfastamentoPersistido;
    };

type ResultadoRemocao =
  | {
      ok: false;
      motivo:
        'afastamento_inexistente';
    }
  | {
      ok: true;
    };

function periodoEstaVigente(
  inicio: Date,
  fim: Date,
  agora = new Date()
): boolean {
  return (
    inicio <= agora &&
    fim >= agora
  );
}

/**
 * Intervalos A e B se sobrepõem quando:
 *
 * A.inicio < B.fim
 * E
 * A.fim > B.inicio
 *
 * Assim:
 * 08:00 -> 12:00
 * 12:00 -> 18:00
 *
 * podem coexistir.
 */
async function existeSobreposicao(
  tx: any,
  servidorId: number,
  inicio: Date,
  fim: Date,
  ignorarId?: number
): Promise<boolean> {
  const conflito =
    await tx.afastamento.findFirst({
      where: {
        servidorId,

        ...(ignorarId
          ? {
              id: {
                not: ignorarId,
              },
            }
          : {}),

        inicio: {
          lt: fim,
        },

        fim: {
          gt: inicio,
        },
      },

      select: {
        id: true,
      },
    });

  return !!conflito;
}

/**
 * Regra de negócio:
 * afastamento VIGENTE implica disponibilidade = ausente.
 *
 * Não fazemos o caminho inverso automaticamente ao fim/exclusão,
 * porque o sistema não conhece a disponibilidade anterior
 * (poderia ser disponivel, ocupado ou ausente por outro motivo).
 */
async function aplicarAusenciaSeVigente(
  tx: any,
  servidorId: number,
  inicio: Date,
  fim: Date
) {
  if (
    !periodoEstaVigente(
      inicio,
      fim
    )
  ) {
    return;
  }

  await tx.servidor.update({
    where: {
      id:
        servidorId,
    },

    data: {
      disponibilidade:
        'ausente',
    },
  });
}

export async function listarAfastamentosDoServidor(
  servidorId: number
): Promise<AfastamentoPersistido[]> {
  return prisma.afastamento.findMany({
    where: {
      servidorId,
    },

    orderBy: [
      {
        inicio: 'desc',
      },
      {
        id: 'desc',
      },
    ],
  });
}

export async function criarAfastamentoDoServidor(
  servidorId: number,
  dados: DadosAfastamento
): Promise<ResultadoCriacao> {
  return prisma.$transaction(
    async (tx): Promise<ResultadoCriacao> => {
      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const servidor =
        await tx.servidor.findUnique({
          where: {
            id:
              servidorId,
          },

          select: {
            id: true,
            ativo: true,
          },
        });

      if (!servidor) {
        return {
          ok: false,
          motivo:
            'servidor_inexistente',
        };
      }

      if (!servidor.ativo) {
        return {
          ok: false,
          motivo:
            'servidor_inativo',
        };
      }

      if (
        await existeSobreposicao(
          tx,
          servidorId,
          dados.inicio,
          dados.fim
        )
      ) {
        return {
          ok: false,
          motivo:
            'periodo_sobreposto',
        };
      }

      const afastamento =
        await tx.afastamento.create({
          data: {
            servidorId,

            inicio:
              dados.inicio,

            fim:
              dados.fim,

            tipo:
              dados.tipo || null,
          },
        });

      /*
       * Mesma transaction:
       * não existe estado onde o afastamento vigente foi salvo
       * mas o servidor continua "disponivel/ocupado".
       */
      await aplicarAusenciaSeVigente(
        tx,
        servidorId,
        dados.inicio,
        dados.fim
      );

      return {
        ok: true,
        afastamento,
      };
    }
  );
}

export async function atualizarAfastamentoDoServidor(
  servidorId: number,
  afastamentoId: number,
  dados: DadosAfastamento
): Promise<ResultadoAtualizacao> {
  return prisma.$transaction(
    async (tx): Promise<ResultadoAtualizacao> => {
      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const servidor =
        await tx.servidor.findUnique({
          where: {
            id:
              servidorId,
          },

          select: {
            id: true,
            ativo: true,
          },
        });

      if (!servidor) {
        return {
          ok: false,
          motivo:
            'servidor_inexistente',
        };
      }

      if (!servidor.ativo) {
        return {
          ok: false,
          motivo:
            'servidor_inativo',
        };
      }

      const atual =
        await tx.afastamento.findFirst({
          where: {
            id:
              afastamentoId,

            servidorId,
          },

          select: {
            id: true,
          },
        });

      if (!atual) {
        return {
          ok: false,
          motivo:
            'afastamento_inexistente',
        };
      }

      if (
        await existeSobreposicao(
          tx,
          servidorId,
          dados.inicio,
          dados.fim,
          afastamentoId
        )
      ) {
        return {
          ok: false,
          motivo:
            'periodo_sobreposto',
        };
      }

      const afastamento =
        await tx.afastamento.update({
          where: {
            id:
              afastamentoId,
          },

          data: {
            inicio:
              dados.inicio,

            fim:
              dados.fim,

            tipo:
              dados.tipo || null,
          },
        });

      await aplicarAusenciaSeVigente(
        tx,
        servidorId,
        dados.inicio,
        dados.fim
      );

      return {
        ok: true,
        afastamento,
      };
    }
  );
}

export async function removerAfastamentoDoServidor(
  servidorId: number,
  afastamentoId: number
): Promise<ResultadoRemocao> {
  return prisma.$transaction(
    async (tx): Promise<ResultadoRemocao> => {
      await travarEstruturaServidor(
        tx,
        servidorId
      );

      const afastamento =
        await tx.afastamento.findFirst({
          where: {
            id:
              afastamentoId,

            servidorId,
          },

          select: {
            id: true,
          },
        });

      if (!afastamento) {
        return {
          ok: false,
          motivo:
            'afastamento_inexistente',
        };
      }

      await tx.afastamento.delete({
        where: {
          id:
            afastamentoId,
        },
      });

      /*
       * Não restauramos disponibilidade automaticamente.
       * Não sabemos qual era o estado legítimo anterior.
       */
      return {
        ok: true,
      };
    }
  );
}
