import type { Server, Socket } from 'socket.io';
import type { PayloadToken } from '../config/jwt.js';
import { ticketIdSocketSchema, validarPayloadSocket } from '../validators/SocketValidator.js';
import { entrarSalaTempoReal, sairSalaTempoReal } from './SocketSalas.js';

/**
 * A sala ticket-<id> transmite somente eventos privados da conversa ao vivo.
 * Leitura histórica usa HTTP autenticado: não requer Socket nem entra na room.
 */
export function registrarSocketTicket(_io: Server, socket: Socket) {
  socket.on('entrar_ticket', async (payload: unknown) => {
    const ticketId = validarPayloadSocket(socket, ticketIdSocketSchema, payload);
    if (ticketId === null) return;

    try {
      const usuario = socket.data.usuario as PayloadToken;
      if (!await entrarSalaTempoReal(socket, usuario, ticketId)) {
        socket.emit('erro_acesso', 'Você não tem acesso ao tempo real deste atendimento.');
      }
    } catch (erro) {
      console.error('Falha ao autorizar sala do ticket:', erro);
      socket.emit('erro_acesso', 'Não foi possível verificar o acesso à conversa.');
    }
  });

  socket.on('sair_ticket', async (payload: unknown) => {
    const ticketId = validarPayloadSocket(socket, ticketIdSocketSchema, payload);
    if (ticketId === null) return;
    await sairSalaTempoReal(socket, ticketId);
  });
}
