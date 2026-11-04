import {
  prisma,
} from '../config/prisma.js';

import {
  criarNotificacao,
  criarNotificacoes,
  tiposNotificacao,
} from './Notificacoes.js';

async function contextoDoTicket(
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

function referenciaDoTicket(
  ticket: {
    id: number;
    titulo: string;
  }
) {
  return `#${ticket.id} — ${ticket.titulo}`;
}


async function nomeDoUsuario(
  usuarioId: number
) {
  const usuario =
    await prisma.usuario.findUnique({
      where: {
        id:
          usuarioId,
      },

      select: {
        nome: true,
      },
    });

  return (
    usuario?.nome ??
    'Equipe de atendimento'
  );
}

/**
 * Um servidor acabou de assumir o ticket.
 *
 * Destinatário:
 * - requerente.
 */
export async function notificarTicketAssumido(
  ticketId: number,
  autorUsuarioId: number
) {
  const ticket =
    await contextoDoTicket(
      ticketId
    );

  if (
    !ticket ||
    !ticket.servidor
  ) {
    return null;
  }

  const nome =
    ticket.servidor
      .usuario.nome;

  return criarNotificacao({
    usuarioId:
      ticket.usuarioId,

    autorUsuarioId,

    ticketId:
      ticket.id,

    tipo:
      tiposNotificacao.ticketAssumido,

    titulo:
      'Atendimento assumido',

    conteudo:
      `${nome} assumiu seu atendimento ${referenciaDoTicket(ticket)} e agora é o responsável pelo acompanhamento.`,
  });
}

/**
 * Nova mensagem assíncrona.
 *
 * Regra:
 * - requerente respondeu -> notifica responsável;
 * - responsável/admin respondeu -> notifica requerente.
 *
 * Se a resposta também retirou o ticket de "pendente",
 * NÃO criamos uma segunda notificação "retomado":
 * a própria "nova resposta" já comunica o fato relevante e
 * evita duas notificações pela mesma ação.
 */
export async function notificarRespostaTicket(
  ticketId: number,
  autorUsuarioId: number
) {
  const [
    ticket,
    nomeAutor,
  ] =
    await Promise.all([
      contextoDoTicket(
        ticketId
      ),

      nomeDoUsuario(
        autorUsuarioId
      ),
    ]);

  if (
    !ticket ||
    !ticket.servidor
  ) {
    return null;
  }

  const responsavelUsuarioId =
    ticket.servidor
      .usuario.id;

  const autorEhDono =
    autorUsuarioId ===
    ticket.usuarioId;

  const destinatarioId =
    autorEhDono
      ? responsavelUsuarioId
      : ticket.usuarioId;

  const conteudo =
    autorEhDono
      ? `${nomeAutor} respondeu no atendimento ${referenciaDoTicket(ticket)}. É sua vez de responder.`
      : `${nomeAutor} respondeu à sua mensagem no atendimento ${referenciaDoTicket(ticket)}. É sua vez de responder.`;

  return criarNotificacao({
    usuarioId:
      destinatarioId,

    autorUsuarioId,

    ticketId:
      ticket.id,

    tipo:
      tiposNotificacao
        .novaResposta,

    titulo:
      'Sua vez de responder',

    conteudo,
  });
}

/**
 * Responsável marcou o atendimento como pendente.
 *
 * Destinatário:
 * - requerente.
 */
export async function notificarTicketPendente(
  ticketId: number,
  autorUsuarioId: number
) {
  const [
    ticket,
    nomeAutor,
  ] =
    await Promise.all([
      contextoDoTicket(
        ticketId
      ),

      nomeDoUsuario(
        autorUsuarioId
      ),
    ]);

  if (!ticket) {
    return null;
  }

  return criarNotificacao({
    usuarioId:
      ticket.usuarioId,

    autorUsuarioId,

    ticketId:
      ticket.id,

    tipo:
      tiposNotificacao
        .ticketPendente,

    titulo:
      'Atendimento pendente',

    conteudo:
      `${nomeAutor} marcou o atendimento ${referenciaDoTicket(ticket)} como pendente. Você será avisado quando ele for retomado.`,
  });
}

/**
 * Retomada EXPLÍCITA pelo responsável.
 *
 * Uma retomada causada por nova resposta é coberta pela
 * notificação "nova_resposta", para não duplicar o sino.
 */
export async function notificarTicketRetomado(
  ticketId: number,
  autorUsuarioId: number
) {
  const [
    ticket,
    nomeAutor,
  ] =
    await Promise.all([
      contextoDoTicket(
        ticketId
      ),

      nomeDoUsuario(
        autorUsuarioId
      ),
    ]);

  if (!ticket) {
    return null;
  }

  return criarNotificacao({
    usuarioId:
      ticket.usuarioId,

    autorUsuarioId,

    ticketId:
      ticket.id,

    tipo:
      tiposNotificacao
        .ticketRetomado,

    titulo:
      'Atendimento retomado',

    conteudo:
      `${nomeAutor} retomou o atendimento ${referenciaDoTicket(ticket)}. O atendimento voltou a ficar em andamento.`,
  });
}

/**
 * Ticket encerrado.
 *
 * - requerente encerrou -> avisa responsável;
 * - responsável encerrou -> avisa requerente;
 * - admin encerrou -> avisa requerente E responsável.
 *
 * O NotificacaoService filtra automaticamente o próprio autor.
 */
export async function notificarTicketEncerrado(
  ticketId: number,
  autorUsuarioId: number
) {
  const [
    ticket,
    nomeAutor,
  ] =
    await Promise.all([
      contextoDoTicket(
        ticketId
      ),

      nomeDoUsuario(
        autorUsuarioId
      ),
    ]);

  if (!ticket) {
    return [];
  }

  const responsavelUsuarioId =
    ticket.servidor
      ?.usuario.id ??
    null;

  const autorEhDono =
    autorUsuarioId ===
    ticket.usuarioId;

  const autorEhResponsavel =
    responsavelUsuarioId !==
      null &&
    autorUsuarioId ===
      responsavelUsuarioId;

  const conteudo =
    `${nomeAutor} encerrou o atendimento ${referenciaDoTicket(ticket)}.`;

  if (
    autorEhDono &&
    responsavelUsuarioId !==
      null
  ) {
    return criarNotificacoes([
      {
        usuarioId:
          responsavelUsuarioId,

        autorUsuarioId,

        ticketId:
          ticket.id,

        tipo:
          tiposNotificacao.ticketEncerrado,

        titulo:
          'Atendimento encerrado',

        conteudo,
      },
    ]);
  }

  if (autorEhResponsavel) {
    return criarNotificacoes([
      {
        usuarioId:
          ticket.usuarioId,

        autorUsuarioId,

        ticketId:
          ticket.id,

        tipo:
          tiposNotificacao.ticketEncerrado,

        titulo:
          'Atendimento encerrado',

        conteudo,
      },
    ]);
  }

  /*
   * Admin ou outra atuação institucional autorizada:
   * ambas as pontas precisam saber que o atendimento terminou.
   */
  const destinos = [
    ticket.usuarioId,
    responsavelUsuarioId,
  ].filter(
    (
      id
    ): id is number =>
      id !== null
  );

  return criarNotificacoes(
    destinos.map(
      (usuarioId) => ({
        usuarioId,
        autorUsuarioId,

        ticketId:
          ticket.id,

        tipo:
          tiposNotificacao.ticketEncerrado,

        titulo:
          'Atendimento encerrado',

        conteudo,
      })
    )
  );
}

/** Acompanhamento voluntário: alertas de ticket para observadores que aceitaram. */
export async function notificarObservadoresTicket(
  ticketId: number,
  autorUsuarioId: number,
  acao: 'assumido' | 'resposta' | 'pendente' | 'retomado' | 'encerrado',
) {
  const observadores = await prisma.ticketObservador.findMany({
    where: { ticketId, status: 'aceito', usuario: { is: { statusConta: 'ativa' } } },
    select: { usuarioId: true },
  });
  if (!observadores.length) return [];
  const mensagens: Record<typeof acao, string> = {
    assumido: 'O atendimento foi assumido.',
    resposta: 'Uma nova resposta foi registrada.',
    pendente: 'O atendimento foi marcado como pendente.',
    retomado: 'O atendimento foi retomado.',
    encerrado: 'O atendimento foi encerrado.',
  };
  return criarNotificacoes(observadores.map(({ usuarioId }) => ({
    usuarioId, autorUsuarioId, ticketId,
    tipo: tiposNotificacao.observadorAtualizacao,
    titulo: `Atualização do atendimento #${ticketId}`,
    conteudo: mensagens[acao],
  })));
}
