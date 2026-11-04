import type {
  Server,
} from 'socket.io';
import { emitirNaSalaTempoReal } from './SocketSalas.js';

let servidorSocket:
  Server | null = null;

/**
 * Registra a instância única do Socket.IO criada por SocketServer.ts.
 *
 * Controllers HTTP usam este módulo apenas para PUBLICAR eventos depois
 * de a persistência ter sido confirmada. Os bytes de anexos nunca passam
 * pelo Socket.IO.
 */
export function registrarServidorSocket(
  io: Server
): void {
  servidorSocket = io;
}

/**
 * Publica uma mensagem de tempo real já persistida no banco.
 *
 * A sala ticket-<id> continua sendo protegida pelo SocketTicket.
 */
export async function emitirNovaMensagemTempoReal(
  ticketId: number,
  mensagem: unknown
): Promise<void> {
  if (!servidorSocket) {
    throw new Error(
      'Socket.IO ainda não foi inicializado.'
    );
  }

  await emitirNaSalaTempoReal(
    servidorSocket,
    ticketId,
    'nova_mensagem',
    mensagem
  );
}
