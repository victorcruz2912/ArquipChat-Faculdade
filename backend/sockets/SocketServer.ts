/*
 * Mensagens de tempo real não são mais persistidas por evento Socket.
 * O Socket.IO desta camada recebe apenas eventos de sessão/ticket e publica
 * `nova_mensagem` depois que o endpoint HTTP confirma a persistência.
 */
import { Server } from 'socket.io';
import type { Server as HttpServer } from 'http';

import { verificarToken, PayloadToken } from '../config/jwt.js';
import { SOCKET_PATH } from '../config/ambiente.js';

import {
  registrarSocketTicket,
} from './SocketTicket.js';
import { registrarSocketTempoReal, restaurarExpiracoesPendentes } from './SocketTempoReal.js';
import { iniciarSocketFila, registrarSalasFila } from './SocketFila.js';
import { iniciarSocketNotificacao } from './SocketNotificacao.js';
import { registrarServidorSocket } from './SocketHub.js';

export function configurarSocket(
  httpServer: HttpServer
) {
  const io = new Server(httpServer, {
    path: SOCKET_PATH,
    cors: {
      origin: '*',
    },
  });

  // Disponibiliza a instância para publishers HTTP pós-persistência.
  registrarServidorSocket(io);

  iniciarSocketFila(io);

  iniciarSocketNotificacao(io);


  restaurarExpiracoesPendentes(io)
  .catch((erro) => {
    console.error(
      'Erro ao restaurar expirações pendentes:',
      erro
    );
  });

  // autenticação do transporte
  io.use((socket, next) => {
    const token =
      socket.handshake.auth?.token;

    if (!token) {
      return next(
        new Error('Token não fornecido')
      );
    }

    try {
      socket.data.usuario =
        verificarToken(token);

      next();
    } catch {
      next(
        new Error(
          'Token inválido ou expirado'
        )
      );
    }
  });

  io.on('connection', (socket) => {
    // Um JWT válido no handshake NÃO deve autorizar a conexão indefinidamente.
    // Cada evento recebido exige que o token original continue válido.
    const tokenOriginal = socket.handshake.auth?.token as string;
    socket.use((_pacote, next) => {
      try {
        socket.data.usuario = verificarToken(tokenOriginal);
        next();
      } catch {
        socket.emit('erro_acesso', 'Sua sessão expirou. Faça login novamente.');
        next(new Error('Token expirado ou revogado.'));
        socket.disconnect(true);
      }
    });

    const usuario =
      socket.data.usuario as PayloadToken & { exp?: number };

    // Encerra o transporte quando o JWT expira, inclusive se o cliente
    // estiver ocioso. Assim também abandona usuario:/nucleo:/admins.
    const atrasoExpiracao = typeof usuario.exp === 'number'
      ? Math.max(0, usuario.exp * 1000 - Date.now())
      : 0;
    const timerExpiracao = setTimeout(() => {
      socket.emit('erro_acesso', 'Sua sessão expirou. Faça login novamente.');
      socket.disconnect(true);
    }, atrasoExpiracao);

    socket.once('disconnect', () => clearTimeout(timerExpiracao));

      void registrarSalasFila(
        socket,
        usuario
      ).catch(
        (erro) => {
          console.error(
            'Erro ao registrar salas do SocketFila:',
            erro
          );
        }
      );

    console.log(
      `🔌 Conectado: ${socket.id} ` +
      `(usuário ${usuario.sub}, ${usuario.nivel})`
    );

    registrarSocketTicket(
      io,
      socket
    );

    registrarSocketTempoReal(
      io,
      socket
    );

    socket.on('disconnect', (motivo) => {
      console.log(
        `❌ Desconectado: ${socket.id} (${motivo})`
      );
    });
  });

  return io;
}