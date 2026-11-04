import {
  prisma,
} from '../config/prisma.js';

import {
  emitirNotificacaoNova,
  emitirNotificacoesInvalidadas,
} from '../sockets/SocketNotificacao.js';

export const tiposNotificacao = {
  ticketAssumido:
    'ticket_assumido',

  novaResposta:
    'nova_resposta',

  ticketPendente:
    'ticket_pendente',

  ticketRetomado:
    'ticket_retomado',

  ticketEncerrado:
    'ticket_encerrado',

  solicitacaoTempoReal:
    'solicitacao_tempo_real',
  conviteObservador: 'convite_observador',
  observadorAtualizacao: 'observador_atualizacao',
} as const;

export type TipoNotificacao =
  typeof tiposNotificacao[
    keyof typeof tiposNotificacao
  ];

const incluirContextoNotificacao = {
  ticket: {
    select: {
      id: true,
      titulo: true,
      status: true,

      nucleo: {
        select: {
          id: true,
          sigla: true,
          nome: true,
        },
      },
    },
  },
} as const;

const LIMITE_TIPO =
  50;

const LIMITE_TITULO =
  120;

const LIMITE_CONTEUDO =
  500;

export interface CriarNotificacaoInput {
  usuarioId: number;
  tipo: TipoNotificacao;
  titulo: string;
  conteudo: string;

  ticketId?: number | null;
  expiraEm?: Date | null;

  /**
   * Se a ação foi causada pelo próprio destinatário,
   * não criamos ruído desnecessário.
   */
  autorUsuarioId?: number | null;
}

function prepararNotificacao(
  dados: CriarNotificacaoInput
) {
  const tipo =
    dados.tipo.trim();

  const titulo =
    dados.titulo.trim();

  const conteudo =
    dados.conteudo.trim();

  if (!tipo) {
    throw new Error(
      'Tipo da notificação é obrigatório.'
    );
  }

  if (
    tipo.length >
    LIMITE_TIPO
  ) {
    throw new Error(
      `Tipo da notificação excede ${LIMITE_TIPO} caracteres.`
    );
  }

  if (!titulo) {
    throw new Error(
      'Título da notificação é obrigatório.'
    );
  }

  if (
    titulo.length >
    LIMITE_TITULO
  ) {
    throw new Error(
      `Título da notificação excede ${LIMITE_TITULO} caracteres.`
    );
  }

  if (!conteudo) {
    throw new Error(
      'Conteúdo da notificação é obrigatório.'
    );
  }

  if (
    conteudo.length >
    LIMITE_CONTEUDO
  ) {
    throw new Error(
      `Conteúdo da notificação excede ${LIMITE_CONTEUDO} caracteres.`
    );
  }

  return {
    ...dados,
    tipo,
    titulo,
    conteudo,
  };
}


export async function criarNotificacao(
  entrada: CriarNotificacaoInput
) {
  const dados =
    prepararNotificacao(
      entrada
    );

  if (
    dados.autorUsuarioId !=
      null &&
    dados.autorUsuarioId ===
      dados.usuarioId
  ) {
    return null;
  }

  const notificacao =
    await prisma.notificacao.create({
      data: {
        usuarioId:
          dados.usuarioId,

        ticketId:
          dados.ticketId ??
          null,

        tipo:
          dados.tipo,

        titulo:
          dados.titulo,

        conteudo:
          dados.conteudo,

        expiraEm:
          dados.expiraEm ??
          null,
      },

      include:
        incluirContextoNotificacao,
    });

  /*
   * Persistência primeiro, Socket depois.
   * Se o usuário estiver offline, a notificação continua no banco.
   */
  // Antes do aceite, o convite não deve revelar o título do ticket.
  emitirNotificacaoNova(
    dados.tipo === tiposNotificacao.conviteObservador
      ? { ...notificacao, ticket: null }
      : notificacao
  );

  return notificacao;
}

export async function criarNotificacoes(
  itens: CriarNotificacaoInput[]
) {
  const preparados =
    itens.map(
      prepararNotificacao
    );

  const filtrados =
    preparados.filter(
      (item) =>
        item.autorUsuarioId ==
          null ||
        item.autorUsuarioId !==
          item.usuarioId
    );

  if (
    filtrados.length === 0
  ) {
    return [];
  }

  /*
   * Criamos tudo em uma única transação.
   * Os emits só acontecem depois de a transação concluir.
   */
  const notificacoes =
    await prisma.$transaction(
      filtrados.map(
        (dados) =>
          prisma.notificacao.create({
            data: {
              usuarioId:
                dados.usuarioId,

              ticketId:
                dados.ticketId ??
                null,

              tipo:
                dados.tipo,

              titulo:
                dados.titulo,

              conteudo:
                dados.conteudo,

              expiraEm:
                dados.expiraEm ??
                null,
            },

            include:
              incluirContextoNotificacao,
          })
      )
    );

  for (
    const notificacao of
    notificacoes
  ) {
    emitirNotificacaoNova(
      notificacao
    );
  }

  return notificacoes;
}


// ============================================================
// Notificações temporárias de conversa em tempo real
// ============================================================

const TIPO_SOLICITACAO_TEMPO_REAL =
  tiposNotificacao
    .solicitacaoTempoReal;

export type MotivoInvalidacaoTempoReal =
  | 'aceita'
  | 'recusada'
  | 'expirada'
  | 'encerrada'
  | 'ticket_indisponivel';

async function contextoTicketTempoReal(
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
      usuarioId: true,

      usuario: {
        select: {
          id: true,
          nome: true,
        },
      },

      servidor: {
        select: {
          id: true,

          usuario: {
            select: {
              id: true,
              nome: true,
            },
          },
        },
      },
    },
  });
}

function referenciaTicket(
  ticket: {
    id: number;
    titulo: string;
  }
) {
  return `#${ticket.id} — ${ticket.titulo}`;
}

/**
 * Notifica somente a OUTRA ponta da conversa.
 *
 * expiraEm deve ser exatamente o timestamp persistido
 * em SessaoTempoReal; não calculamos outro prazo aqui.
 */
export async function notificarSolicitacaoTempoReal(
  ticketId: number,
  solicitadoPorId: number,
  expiraEm: Date
) {
  const ticket =
    await contextoTicketTempoReal(
      ticketId
    );

  if (
    !ticket ||
    !ticket.servidor
  ) {
    return null;
  }

  const requerenteId =
    ticket.usuarioId;

  const responsavelId =
    ticket.servidor
      .usuario.id;

  let destinatarioId:
    number | null =
      null;

  let nomeSolicitante =
    '';

  if (
    solicitadoPorId ===
    requerenteId
  ) {
    destinatarioId =
      responsavelId;

    nomeSolicitante =
      ticket.usuario.nome;

  } else if (
    solicitadoPorId ===
    responsavelId
  ) {
    destinatarioId =
      requerenteId;

    nomeSolicitante =
      ticket.servidor
        .usuario.nome;
  }

  if (
    destinatarioId ===
    null
  ) {
    return null;
  }

  return criarNotificacao({
    usuarioId:
      destinatarioId,

    autorUsuarioId:
      solicitadoPorId,

    ticketId:
      ticket.id,

    tipo:
      TIPO_SOLICITACAO_TEMPO_REAL,

    titulo:
      'Conversa ao vivo solicitada',

    conteudo:
      `${nomeSolicitante} quer iniciar uma conversa ao vivo no atendimento ${referenciaTicket(ticket)}. Responda antes que a solicitação expire.`,

    expiraEm,
  });
}

/**
 * Mantém o registro para auditoria, mas antecipa expiraEm
 * e avisa a interface para remover imediatamente o item.
 */
export async function invalidarSolicitacaoTempoReal(
  ticketId: number,
  motivo: MotivoInvalidacaoTempoReal
) {
  const agora =
    new Date();

  const ativas =
    await prisma.notificacao.findMany({
      where: {
        ticketId,

        tipo:
          TIPO_SOLICITACAO_TEMPO_REAL,

        expiraEm: {
          gt:
            agora,
        },
      },

      select: {
        id: true,
        usuarioId: true,
      },
    });

  if (
    ativas.length ===
    0
  ) {
    return [];
  }

  const ids =
    ativas.map(
      (item) =>
        item.id
    );

  await prisma.notificacao.updateMany({
    where: {
      id: {
        in:
          ids,
      },
    },

    data: {
      expiraEm:
        agora,
    },
  });

  const porUsuario =
    new Map<
      number,
      number[]
    >();

  for (
    const notificacao of
    ativas
  ) {
    const idsDoUsuario =
      porUsuario.get(
        notificacao.usuarioId
      ) ??
      [];

    idsDoUsuario.push(
      notificacao.id
    );

    porUsuario.set(
      notificacao.usuarioId,
      idsDoUsuario
    );
  }

  for (
    const [
      usuarioId,
      notificacaoIds,
    ] of porUsuario
  ) {
    emitirNotificacoesInvalidadas(
      usuarioId,
      notificacaoIds,
      motivo
    );
  }

  return ids;
}
