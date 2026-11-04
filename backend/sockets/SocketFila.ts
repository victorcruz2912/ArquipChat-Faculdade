import type {
  Server,
  Socket,
} from 'socket.io';

import type {
  PayloadToken,
} from '../config/jwt.js';
import { revalidarSalaTempoReal } from './SocketSalas.js';

import {
  prisma,
} from '../config/prisma.js';

import {
  nucleosEmQueExerceChefia,
} from '../services/ChefeDeNucleo.js';

let ioFila:
  Server | null =
    null;

/**
 * SocketFila
 * ------------------------------------------------------------
 * Mantém as salas que representam filas/painéis:
 *
 * usuario:<usuarioId>
 * nucleo:<nucleoId>
 * fila:analise
 * admins
 *
 * Não substitui SocketTicket, que cuida da sala restrita
 * ticket-<id>.
 */
export function iniciarSocketFila(
  io: Server
) {
  ioFila =
    io;
}

export async function registrarSalasFila(
  socket: Socket,
  usuario: PayloadToken
) {
  await socket.join(
    `usuario:${usuario.sub}`
  );

  if (
    usuario.nivel ===
    'admin'
  ) {
    await socket.join(
      'admins'
    );

    await socket.join(
      'fila:analise'
    );

    return;
  }

  if (
    usuario.nivel !==
    'servidor'
  ) {
    return;
  }

  const servidor =
    await prisma.servidor.findUnique({
      where: {
        usuarioId:
          usuario.sub,
      },

      select: {
        id: true,
        ativo: true,

        nucleos: {
          where: {
            nucleo: {
              ativo: true,
            },
          },

          select: {
            nucleoId: true,
          },
        },
      },
    });

  if (
    !servidor?.ativo
  ) {
    return;
  }

  for (
    const vinculo of
    servidor.nucleos
  ) {
    await socket.join(
      `nucleo:${vinculo.nucleoId}`
    );
  }

  const chefiasAtivas =
    await nucleosEmQueExerceChefia(
      servidor.id
    );

  if (
    chefiasAtivas.length > 0
  ) {
    await socket.join(
      'fila:analise'
    );
  }
}

async function buscarPayloadTicket(
  ticketId: number
) {
  return prisma.ticket.findUnique({
    where: {
      id:
        ticketId,
    },

    select: {
      id: true,
      titulo: true,
      status: true,
      prioridade: true,
      criadoEm: true,
      usuarioId: true,
      nucleoId: true,
      servidorId: true,

      assunto: {
        select: {
          id: true,
          nome: true,
        },
      },

      nucleo: {
        select: {
          id: true,
          sigla: true,
          nome: true,
        },
      },

      usuario: {
        select: {
          id: true,
          nome: true,
          email: true,
          afiliacao: true,
        },
      },

      servidor: {
        select: {
          id: true,
          cargo: true,

          usuario: {
            select: {
              id: true,
              nome: true,
              email: true,
            },
          },
        },
      },
    },
  });
}

type EventoTicket =
  | 'ticket:criado'
  | 'ticket:assumido'
  | 'ticket:respondido'
  | 'ticket:retomado'
  | 'ticket:pendente'
  | 'ticket:encerrado'
  | 'ticket:cancelado';

async function emitirEventoTicket(
  evento: EventoTicket,
  ticketId: number
) {
  if (!ioFila) {
    return;
  }

  const ticket =
    await buscarPayloadTicket(
      ticketId
    );

  if (!ticket) {
    return;
  }

  // Remove membros obsoletos antes de publicar dados na room privada.
  // Se a validação falhar, a distribuição às filas continua, mas a room
  // ticket-<id> fica fora do broadcast (falha fechada).
  let salaSegura = true;
  try {
    await revalidarSalaTempoReal(ioFila, ticketId);
  } catch (erro) {
    salaSegura = false;
    console.error(`Falha ao revalidar sala ${ticketId}:`, erro);
  }

  let destino = ioFila
    .to(`usuario:${ticket.usuarioId}`)
    .to('admins');

  if (salaSegura) {
    destino = destino.to(`ticket-${ticket.id}`);
  }

  /*
   * Ticket com núcleo:
   * toda a equipe daquele núcleo atualiza a fila/painel.
   */
  if (
    ticket.nucleoId
  ) {
    destino =
      destino.to(
        `nucleo:${ticket.nucleoId}`
      );
  }

  /*
   * Ticket sem núcleo:
   * em_analise vive na esteira institucional.
   *
   * O cancelamento também precisa chegar à esteira para
   * remover o card imediatamente.
   */
  if (
    !ticket.nucleoId &&
    (
      ticket.status ===
        'em_analise' ||
      ticket.status ===
        'cancelado'
    )
  ) {
    destino =
      destino.to(
        'fila:analise'
      );
  }

  destino.emit(
    evento,
    ticket
  );

  /*
   * Pendente/encerrado tornam a conversa ao vivo indisponível.
   * O banco já é encerrado pelo Controller; este evento apenas
   * sincroniza a UI dos participantes.
   */
  if (
    salaSegura &&
    (evento === 'ticket:pendente' ||
     evento === 'ticket:encerrado' ||
     evento === 'ticket:cancelado')
  ) {
    ioFila
      .to(
        `ticket-${ticket.id}`
      )
      .emit(
        'tempo_real_encerrado',
        {
          motivo:
            evento,
        }
      );
  }
}

export async function emitirTicketCriado(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:criado',
    ticketId
  );
}

export async function emitirTicketAssumido(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:assumido',
    ticketId
  );
}

export async function emitirTicketRespondido(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:respondido',
    ticketId
  );
}

export async function emitirTicketRetomado(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:retomado',
    ticketId
  );
}

export async function emitirTicketPendente(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:pendente',
    ticketId
  );
}

export async function emitirTicketEncerrado(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:encerrado',
    ticketId
  );
}

export async function emitirTicketCancelado(
  ticketId: number
) {
  await emitirEventoTicket(
    'ticket:cancelado',
    ticketId
  );
}
