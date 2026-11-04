import type {
  Server,
} from 'socket.io';

import type {
  Notificacao,
} from '../generated/client.js';

let ioNotificacao:
  Server | null =
    null;

/**
 * SocketNotificacao
 * ------------------------------------------------------------
 * Não cria outro servidor Socket.IO.
 * Apenas recebe a mesma instância criada por SocketServer.ts.
 *
 * As salas usuario:<id> já são registradas no fluxo global
 * de conexão (hoje em SocketFila.registrarSalasFila).
 */
export function iniciarSocketNotificacao(
  io: Server
) {
  ioNotificacao =
    io;
}

export function emitirNotificacaoNova(
  notificacao: Notificacao
) {
  if (!ioNotificacao) {
    return;
  }

  ioNotificacao
    .to(
      `usuario:${notificacao.usuarioId}`
    )
    .emit(
      'notificacao:nova',
      notificacao
    );
}


export type MotivoNotificacaoInvalidada =
  | 'aceita'
  | 'recusada'
  | 'expirada'
  | 'encerrada'
  | 'ticket_indisponivel';

/**
 * Remove imediatamente da UI notificações temporárias
 * que deixaram de ser acionáveis.
 *
 * O registro continua persistido no banco com expiraEm antecipado.
 */
export function emitirNotificacoesInvalidadas(
  usuarioId: number,
  ids: number[],
  motivo: MotivoNotificacaoInvalidada
) {
  if (
    !ioNotificacao ||
    ids.length === 0
  ) {
    return;
  }

  ioNotificacao
    .to(
      `usuario:${usuarioId}`
    )
    .emit(
      'notificacao:invalidada',
      {
        ids,
        motivo,
      }
    );
}
