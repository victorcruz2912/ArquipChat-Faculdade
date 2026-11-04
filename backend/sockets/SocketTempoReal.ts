import type { Server, Socket } from 'socket.io';

import { prisma } from '../config/prisma.js';
import type { PayloadToken } from '../config/jwt.js';

import { ticketIdSocketSchema, validarPayloadSocket } from '../validators/SocketValidator.js';
import { obterContextoTempoReal } from '../services/PermissoesSocket.js';
import { emitirNaSalaTempoReal } from './SocketSalas.js';

import {
  invalidarSolicitacaoTempoReal,
  notificarSolicitacaoTempoReal,
} from '../services/Notificacoes.js';

const EXPIRACAO_MS = 60_000;
const LOCK_TEMPO_REAL_SERVIDOR = 1001;
const LOCK_TEMPO_REAL_TICKET = 1002;

// IMPORTANTE:
// fica no escopo do módulo, não dentro de registrarSocketTempoReal().
//
// Assim todos os sockets compartilham o mesmo mapa de timers.
// Se estivesse dentro da função, cada conexão teria seu próprio Map.

const timersExpiracao =
    new Map<number, NodeJS.Timeout>();


// ─────────────────────────────────────────────
// CONSULTAS AUXILIARES
// ─────────────────────────────────────────────

async function sessaoEmAberto(
    ticketId: number
) {
    return prisma.sessaoTempoReal.findFirst({
        where: {
            ticketId,

            status: {
                in: [
                    'solicitada',
                    'ativa',
                ],
            },
        },

        orderBy: {
            solicitadaEm: 'desc',
        },
    });
}


// ─────────────────────────────────────────────
// EXPIRAÇÃO
// ─────────────────────────────────────────────

function cancelarExpiracao(
  sessaoId: number
) {
  const timer =
    timersExpiracao.get(sessaoId);

    if (!timer) {
        return;
    }

    clearTimeout(timer);

  timersExpiracao.delete(
    sessaoId
  );
}


async function expirarSessao(
  io: Server,
  sessaoId: number,
  ticketId: number
) {
  const resultado =
    await prisma.sessaoTempoReal.updateMany({
      where: {
        id: sessaoId,
        ticketId,
        status: 'solicitada',

        expiraEm: {
          lte: new Date(),
        },
      },

      data: {
        status: 'expirada',
      },
    });

  if (resultado.count === 0) {
    return;
  }

  /*
   * A notificação temporária usa o mesmo expiraEm da sessão.
   * Na expiração natural ela já deixaria de aparecer pela API,
   * mas mantemos a invalidação centralizada por consistência.
   */
  void invalidarSolicitacaoTempoReal(
    ticketId,
    'expirada'
  ).catch((erro) => {
    console.error(
      'Erro ao invalidar notificação de tempo real expirada:',
      erro
    );
  });

  await emitirNaSalaTempoReal(
    io,
    ticketId,
    'tempo_real_expirado',
      {
        sessaoId,
      }
  );
}


function agendarExpiracao(
  io: Server,
  sessaoId: number,
  ticketId: number,
  expiraEm: Date
) {
  cancelarExpiracao(sessaoId);

  const atraso =
    Math.max(
      0,
      expiraEm.getTime() -
      Date.now()
    );

  const timer =
    setTimeout(() => {
      timersExpiracao.delete(
        sessaoId
      );

      expirarSessao(
        io,
        sessaoId,
        ticketId
      ).catch((erro) => {
        console.error(
          'Erro ao expirar sessão de tempo real:',
          erro
        );
      });
    }, atraso);

  timersExpiracao.set(
    sessaoId,
    timer
  );
}

export async function
  restaurarExpiracoesPendentes(
    io: Server
  ) {
  const agora = new Date();

  // Primeiro limpa solicitações que venceram
  // enquanto o Node estava desligado.
  await prisma.sessaoTempoReal.updateMany({
    where: {
      status: 'solicitada',

      expiraEm: {
        lte: agora,
      },
    },

    data: {
      status: 'expirada',
    },
  });

  // Depois restaura os timers das
  // solicitações que ainda têm prazo.
  const sessoes =
    await prisma.sessaoTempoReal.findMany({
      where: {
        status: 'solicitada',

        expiraEm: {
          gt: agora,
        },
      },

      select: {
        id: true,
        ticketId: true,
        expiraEm: true,
      },
    });

  for (const sessao of sessoes) {
    if (!sessao.expiraEm) {
      continue;
    }

    agendarExpiracao(
      io,
      sessao.id,
      sessao.ticketId,
      sessao.expiraEm
    );
  }
}

// ─────────────────────────────────────────────
// REGISTRO DOS EVENTOS
// ─────────────────────────────────────────────

export function registrarSocketTempoReal(
    io: Server,
    socket: Socket
) {
  // ───────────────────────────────────────────
  // CONSULTAR ESTADO
  // ───────────────────────────────────────────

  socket.on(
    'consultar_tempo_real',
    async (payload: unknown) => {
      const ticketId =
        validarPayloadSocket(
          socket,
          ticketIdSocketSchema,
          payload
        );

      if (ticketId === null) {
        return;
      }

      const usuario =
        socket.data.usuario as PayloadToken;

      const contexto =
        await obterContextoTempoReal(
          usuario,
          ticketId
        );

      if (
        !contexto.ticket ||
        !contexto.papel
      ) {
        socket.emit(
          'erro_acesso',
          'Você não participa deste atendimento.'
        );

        return;
      }

      const sessao =
        await sessaoEmAberto(ticketId);

      socket.emit(
        'estado_tempo_real',
        sessao
      );
    }
  );


// ───────────────────────────────────────────
// SOLICITAR
// ───────────────────────────────────────────

socket.on(
  'solicitar_tempo_real',
  async (payload: unknown) => {
    const ticketId =
      validarPayloadSocket(
        socket,
        ticketIdSocketSchema,
        payload
      );

    if (ticketId === null) {
      return;
    }

    const usuario =
      socket.data.usuario as PayloadToken;

    const contexto =
      await obterContextoTempoReal(
        usuario,
        ticketId
      );

    if (
      !contexto.ticket ||
      !contexto.papel
    ) {
      socket.emit(
        'erro_acesso',
        'Você não participa deste atendimento.'
      );

      return;
    }

    const ticket =
      contexto.ticket;

    // Tempo real só existe depois
    // de um servidor assumir o Ticket.
    if (ticket.servidorId === null) {
      socket.emit(
        'erro_tempo_real',
        'Este atendimento ainda não foi assumido.'
      );

      return;
    }

    // Estados finais.
    if (
      ticket.status === 'encerrado' ||
      ticket.status === 'cancelado'
    ) {
      socket.emit(
        'erro_tempo_real',
        'Este atendimento está finalizado.'
      );

      return;
    }

    const criacao =
      await prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`
      SELECT pg_advisory_xact_lock(
        ${LOCK_TEMPO_REAL_TICKET}::int,
        ${ticketId}::int
      )::text AS lock
    `;

          // Serializa a solicitação com alterações de estado
          // do ticket (pendência, encerramento, transferência).
          const ticketsBloqueados = await tx.$queryRaw<
            Array<{
              usuarioId: number;
              servidorId: number | null;
              servidorUsuarioId: number | null;
              status: string;
            }>
          >`
            SELECT
              t."usuarioId",
              t."servidorId",
              t."status",
              s."usuarioId" AS "servidorUsuarioId"
            FROM "tickets" t
            LEFT JOIN "servidores" s
              ON s."id" = t."servidorId"
            WHERE t."id" = ${ticketId}
            FOR UPDATE OF t
          `;

          const ticketAtual = ticketsBloqueados[0];
          const estadoValido =
            ticketAtual?.status === 'em_atendimento' ||
            ticketAtual?.status === 'respondido';
          const participanteAtual =
            ticketAtual?.usuarioId === usuario.sub ||
            ticketAtual?.servidorUsuarioId === usuario.sub;

          if (
            !ticketAtual ||
            !ticketAtual.servidorId ||
            !estadoValido ||
            !participanteAtual
          ) {
            return {
              ok: false as const,
              motivo: 'indisponivel' as const,
            };
          }

          const existente =
            await tx.sessaoTempoReal.findFirst({
              where: {
                ticketId,

                status: {
                  in: [
                    'solicitada',
                    'ativa',
                  ],
                },
              },
            });

          if (existente) {
            return {
              ok: false as const,
              motivo: 'existente' as const,
            };
          }

          const expiraEm =
            new Date(
              Date.now() +
              EXPIRACAO_MS
            );

          const sessao =
            await tx.sessaoTempoReal.create({
              data: {
                ticketId,

                solicitadoPorId:
                  usuario.sub,

                status:
                  'solicitada',

                expiraEm,
              },
            });

          return {
            ok: true as const,
            sessao,
            expiraEm,
          };
        }
      );

    if (!criacao.ok) {
      socket.emit(
        'erro_tempo_real',
        criacao.motivo === 'indisponivel'
          ? 'Este atendimento não está mais disponível para conversa ao vivo.'
          : 'Já existe uma solicitação ou sessão em andamento.'
      );

      return;
    }

    const {
      sessao,
      expiraEm,
    } = criacao;

    await emitirNaSalaTempoReal(
      io,
      ticketId,
      'tempo_real_solicitado',
        {
          sessaoId:
            sessao.id,

          porUsuarioId:
            usuario.sub,

          expiraEm:
            sessao.expiraEm,
        }
    );

    agendarExpiracao(
      io,
      sessao.id,
      ticketId,
      expiraEm
    );

    /*
     * Banco primeiro, notificação depois.
     * Reutiliza exatamente o expiraEm persistido na sessão.
     */
    if (sessao.expiraEm) {
      void notificarSolicitacaoTempoReal(
        ticketId,
        usuario.sub,
        sessao.expiraEm
      ).catch((erro) => {
        console.error(
          'Erro ao criar notificação de solicitação de tempo real:',
          erro
        );
      });
    }
  }
);

// ───────────────────────────────────────────
// ACEITAR
// ───────────────────────────────────────────

  socket.on(
    'aceitar_tempo_real',
    async (payload: unknown) => {
      const ticketId =
        validarPayloadSocket(
          socket,
          ticketIdSocketSchema,
          payload
        );

      if (ticketId === null) {
        return;
      }

      const usuario =
        socket.data.usuario as PayloadToken;

      const contexto =
        await obterContextoTempoReal(
          usuario,
          ticketId
        );

      if (
        !contexto.ticket ||
        !contexto.papel
      ) {
        socket.emit(
          'erro_acesso',
          'Você não participa deste atendimento.'
        );

        return;
      }

      const sessao =
        await prisma.sessaoTempoReal.findFirst({
          where: {
            ticketId,
            status: 'solicitada',
          },

          orderBy: {
            solicitadaEm: 'desc',
          },
        });

      if (!sessao) {
        socket.emit(
          'erro_tempo_real',
          'Não há solicitação pendente.'
        );

        return;
      }

      if (
        sessao.solicitadoPorId ===
        usuario.sub
      ) {
        socket.emit(
          'erro_tempo_real',
          'Você não pode aceitar a própria solicitação.'
        );

        return;
      }

      const resultado =
        await prisma.$transaction(
          async (tx) => {
            // Releitura dentro da transaction:
            // não confiamos apenas no Ticket que lemos
            // anteriormente.
            const ticketAtual =
              await tx.ticket.findUnique({
                where: {
                  id: ticketId,
                },

                select: {
                  servidorId: true,
                  status: true,
                },
              });

            if (
              !ticketAtual?.servidorId ||
              ticketAtual.status === 'encerrado' ||
              ticketAtual.status === 'cancelado'
            ) {
              return {
                ok: false as const,
                motivo: 'indisponivel' as const,
              };
            }

            const servidorId =
              ticketAtual.servidorId;

            /*
             * AC-014:
             * trava lógica exclusiva para o servidor.
             *
             * (1001, servidorId)
             * identifica "tempo real deste servidor".
             */
            await tx.$queryRaw`
        SELECT pg_advisory_xact_lock(
          ${LOCK_TEMPO_REAL_SERVIDOR}::int,
          ${servidorId}::int
        )::text AS lock
      `;

            // IMPORTANTE:
            // a consulta acontece DEPOIS de pegar o lock.
            const ocupado =
              await tx.sessaoTempoReal.findFirst({
                where: {
                  status: 'ativa',

                  id: {
                    not: sessao.id,
                  },

                  ticket: {
                    servidorId,
                  },
                },
              });

            if (ocupado) {
              return {
                ok: false as const,
                motivo: 'ocupado' as const,
              };
            }

            const atualizacao =
              await tx.sessaoTempoReal.updateMany({
                where: {
                  id: sessao.id,
                  ticketId,
                  status: 'solicitada',
                  expiraEm: {
                  gt: new Date(),
                  },

                  solicitadoPorId: {
                    not: usuario.sub,
                  },
                },

                data: {
                  status: 'ativa',
                  aceitaEm: new Date(),
                  aceitaPorId: usuario.sub,
                },
              });

            if (atualizacao.count === 0) {
              return {
                ok: false as const,
                motivo: 'mudou' as const,
              };
            }

            return {
              ok: true as const,
            };
          }
        );

      if (!resultado.ok) {
        if (resultado.motivo === 'ocupado') {
          socket.emit(
            'erro_tempo_real',
            'O atendente já está em uma conversa ao vivo com outro atendimento.'
          );
        } else if (
          resultado.motivo === 'indisponivel'
        ) {
          socket.emit(
            'erro_tempo_real',
            'Este atendimento não está mais disponível para conversa ao vivo.'
          );
        } else {
          socket.emit(
            'erro_tempo_real',
            'Esta solicitação já foi respondida ou expirou.'
          );
        }

        return;
      }

      cancelarExpiracao(sessao.id);

      void invalidarSolicitacaoTempoReal(
        ticketId,
        'aceita'
      ).catch((erro) => {
        console.error(
          'Erro ao invalidar notificação de tempo real aceita:',
          erro
        );
      });

      await emitirNaSalaTempoReal(
        io,
        ticketId,
        'tempo_real_aceito',
          {
            sessaoId:
              sessao.id,
          }
      );
    }
  );


  // ───────────────────────────────────────────
  // RECUSAR
  // ───────────────────────────────────────────

  socket.on(
    'recusar_tempo_real',
    async (payload: unknown) => {
      const ticketId =
        validarPayloadSocket(
          socket,
          ticketIdSocketSchema,
          payload
        );

      if (ticketId === null) {
        return;
      }
      const usuario =
        socket.data.usuario as PayloadToken;

      const contexto =
        await obterContextoTempoReal(
          usuario,
          ticketId
        );

      if (
        !contexto.ticket ||
        !contexto.papel
      ) {
        socket.emit(
          'erro_acesso',
          'Você não participa deste atendimento.'
        );

        return;
      }

      const sessao =
        await prisma.sessaoTempoReal.findFirst({
          where: {
            ticketId,
            status: 'solicitada',
          },

          orderBy: {
            solicitadaEm: 'desc',
          },
        });

      if (!sessao) {
        socket.emit(
          'erro_tempo_real',
          'Não há solicitação pendente.'
        );

        return;
      }

      if (
        sessao.solicitadoPorId ===
        usuario.sub
      ) {
        socket.emit(
          'erro_tempo_real',
          'Você não pode recusar a própria solicitação.'
        );

        return;
      }

      /*
       * Mesma proteção da aceitação:
       * somente SOLICITADA pode virar RECUSADA.
       */
      const resultado =
        await prisma.sessaoTempoReal.updateMany({
          where: {
            id: sessao.id,
            status: 'solicitada',

            solicitadoPorId: {
              not: usuario.sub,
            },
          },

          data: {
            status: 'recusada',
          },
        });

      if (resultado.count === 0) {
        socket.emit(
          'erro_tempo_real',
          'Esta solicitação já foi respondida ou expirou.'
        );

        return;
      }

      cancelarExpiracao(sessao.id);

      void invalidarSolicitacaoTempoReal(
        ticketId,
        'recusada'
      ).catch((erro) => {
        console.error(
          'Erro ao invalidar notificação de tempo real recusada:',
          erro
        );
      });

      await emitirNaSalaTempoReal(
        io,
        ticketId,
        'tempo_real_recusado',
          {
            sessaoId:
              sessao.id,
          }
      );
    }
  );

  // ───────────────────────────────────────────
  // ENCERRAR SESSÃO ATIVA
  // ───────────────────────────────────────────

  socket.on(
    'encerrar_tempo_real',
    async (payload: unknown) => {
      const ticketId =
        validarPayloadSocket(
          socket,
          ticketIdSocketSchema,
          payload
        );

      if (ticketId === null) {
        return;
      }

      const usuario =
        socket.data.usuario as PayloadToken;

      const contexto = await obterContextoTempoReal(usuario, ticketId);
      if (!contexto.papel) {
        socket.emit('erro_acesso', 'Você não pode encerrar esta conversa.');
        return;
      }

      const sessao =
        await prisma.sessaoTempoReal.findFirst({
          where: {
            ticketId,
            status: 'ativa',
          },

          orderBy: {
            solicitadaEm: 'desc',
          },
        });

      if (!sessao) {
        socket.emit(
          'erro_tempo_real',
          'Não existe conversa ao vivo ativa.'
        );

        return;
      }

      const ehParticipante =
        sessao.solicitadoPorId === usuario.sub ||
        sessao.aceitaPorId === usuario.sub;

      if (!ehParticipante) {
        socket.emit(
          'erro_acesso',
          'Você não participa desta sessão.'
        );

        return;
      }

      const resultado =
        await prisma.sessaoTempoReal.updateMany({
          where: {
            id: sessao.id,
            status: 'ativa',
          },

          data: {
            status: 'encerrada',
            encerradaEm: new Date(),
          },
        });

      if (resultado.count === 0) {
        socket.emit(
          'erro_tempo_real',
          'Esta conversa já foi encerrada.'
        );

        return;
      }

      /*
       * Normalmente a notificação de solicitação já foi invalidada
       * no aceite. Esta chamada é idempotente e limpa qualquer
       * estado temporário residual.
       */
      void invalidarSolicitacaoTempoReal(
        ticketId,
        'encerrada'
      ).catch((erro) => {
        console.error(
          'Erro ao invalidar notificação de tempo real encerrada:',
          erro
        );
      });

      await emitirNaSalaTempoReal(
        io,
        ticketId,
        'tempo_real_encerrado',
          {
            sessaoId: sessao.id,
          }
      );
    }
  );
}
