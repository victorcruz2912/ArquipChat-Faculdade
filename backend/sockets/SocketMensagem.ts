import type {
    Server,
    Socket,
  } from 'socket.io';
  
  import { prisma } from '../config/prisma.js';
  
  import { PayloadToken } from '../config/jwt.js';

  import { mensagemSocketSchema, validarPayloadSocket } from '../validators/SocketValidator.js';
  
  import { tipoRemetenteDoNivel } from '../services/Permissoes.js';
  import { obterContextoTempoReal } from '../services/PermissoesSocket.js';
  
  export function registrarSocketMensagem(
    io: Server,
    socket: Socket
  ) {
    socket.on(
      'enviar_mensagem',
      async (
        payload: unknown
      ) => {
        const dados =
          validarPayloadSocket(
            socket,
            mensagemSocketSchema,
            payload
          );
    
        if (!dados) {
          return;
        }
    
        const {
          ticketId,
          conteudo,
        } = dados;
  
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
  
        if (
          ticket.servidorId === null
        ) {
          socket.emit(
            'erro_mensagem',
            'Este atendimento ainda não foi assumido.'
          );
  
          return;
        }
  
        if (
          ticket.status === 'encerrado' ||
          ticket.status === 'cancelado'
        ) {
          socket.emit(
            'erro_mensagem',
            'Este atendimento está finalizado.'
          );
  
          return;
        }
  
        const sessaoAtiva =
          await prisma.sessaoTempoReal.findFirst({
            where: {
              ticketId,
              status: 'ativa',
            },
          });
  
        if (!sessaoAtiva) {
          socket.emit(
            'erro_mensagem',
            'A conversa ao vivo precisa ser solicitada e aceita antes.'
          );
  
          return;
        }
  
        const participaDaSessao =
          sessaoAtiva.solicitadoPorId ===
            usuario.sub ||
          sessaoAtiva.aceitaPorId ===
            usuario.sub;
  
        if (!participaDaSessao) {
          socket.emit(
            'erro_mensagem',
            'Você não participa desta sessão ao vivo.'
          );
  
          return;
        }
  
        try {
          const mensagem =
            await prisma.mensagem.create({
              data: {
                ticketId,
                conteudo,
                usuarioId: usuario.sub,
                tipoRemetente:
                  tipoRemetenteDoNivel(
                    usuario.nivel
                  ),
                canal: 'tempo_real',
              },
            });
  
          io
            .to(`ticket-${ticketId}`)
            .emit(
              'nova_mensagem',
              mensagem
            );
        } catch (err) {
          console.error(
            'Erro ao salvar mensagem:',
            err
          );
  
          socket.emit(
            'erro_mensagem',
            'Não foi possível enviar a mensagem.'
          );
        }
      }
    );
  }