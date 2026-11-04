import type { Server, Socket } from 'socket.io';
import type { PayloadToken } from '../config/jwt.js';
import { permissoesDoTicket } from '../services/Permissoes.js';

function nomeSala(ticketId: number): string {
  return `ticket-${ticketId}`;
}

function tokenAindaValido(usuario: PayloadToken): boolean {
  // O token é verificado criptograficamente no handshake; depois conferimos
  // também o prazo de validade antes de permitir acesso a eventos privados.
  const expiraEm = (usuario as PayloadToken & { exp?: number }).exp;
  return typeof expiraEm === 'number' && expiraEm * 1000 > Date.now();
}

export async function podeEntrarSalaTempoReal(
  usuario: PayloadToken,
  ticketId: number
): Promise<boolean> {
  if (!tokenAindaValido(usuario)) {
    return false;
  }

  const permissoes = await permissoesDoTicket(usuario, ticketId);
  return permissoes?.podeParticiparTempoReal === true;
}

/** Retira os membros cujo acesso ao tempo real deixou de ser válido. */
export async function revalidarSalaTempoReal(
  io: Server,
  ticketId: number
): Promise<void> {
  const sala = nomeSala(ticketId);
  const sockets = await io.in(sala).fetchSockets();

  // Não fazemos broadcast se a checagem falhar: falha fechada.
  await Promise.all(sockets.map(async (socket) => {
    const usuario = socket.data.usuario as PayloadToken | undefined;
    let autorizado = false;

    try {
      autorizado = !!usuario && await podeEntrarSalaTempoReal(usuario, ticketId);
    } catch (erro) {
      console.error(`Falha ao revalidar socket do ticket ${ticketId}:`, erro);
    }

    if (!autorizado) {
      await socket.leave(sala);
      socket.emit('acesso_tempo_real_revogado', { ticketId });
    }
  }));
}

/** Revalida ANTES de cada evento privado; nenhum payload sai sem a checagem. */
export async function emitirNaSalaTempoReal(
  io: Server,
  ticketId: number,
  evento: string,
  payload: unknown
): Promise<void> {
  try {
    await revalidarSalaTempoReal(io, ticketId);
  } catch (erro) {
    // A persistência já aconteceu para `nova_mensagem`. Se o adapter falhar,
    // NÃO enviamos conteúdo privado a uma room potencialmente desatualizada.
    // Também não deixamos um listener Socket gerar rejection não tratada.
    console.error(`Broadcast ${evento} bloqueado: sala ${ticketId} não validada`, erro);
    return;
  }

  io.to(nomeSala(ticketId)).emit(evento, payload);
}

export async function entrarSalaTempoReal(
  socket: Socket,
  usuario: PayloadToken,
  ticketId: number
): Promise<boolean> {
  const autorizado = await podeEntrarSalaTempoReal(usuario, ticketId);

  if (!autorizado) {
    await socket.leave(nomeSala(ticketId));
    return false;
  }

  await socket.join(nomeSala(ticketId));
  return true;
}

export async function sairSalaTempoReal(
  socket: Socket,
  ticketId: number
): Promise<void> {
  await socket.leave(nomeSala(ticketId));
}
