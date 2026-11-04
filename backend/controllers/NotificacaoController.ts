import type {
  Request,
  Response,
} from 'express';

import {
  prisma,
} from '../config/prisma.js';

function limiteDaQuery(
  valor: unknown
) {
  const numero =
    Number(
      valor
    );

  if (
    !Number.isInteger(numero) ||
    numero <= 0
  ) {
    return 20;
  }

  return Math.min(
    numero,
    50
  );
}

function filtroAtiva(
  agora: Date
) {
  return {
    OR: [
      {
        expiraEm:
          null,
      },
      {
        expiraEm: {
          gt:
            agora,
        },
      },
    ],
  };
}

export async function listarMinhasNotificacoes(
  req: Request,
  res: Response
) {
  const usuarioId =
    req.usuario!.sub;

  const limite =
    limiteDaQuery(
      req.query.limite
    );

  const agora =
    new Date();

  const notificacoes =
    await prisma.notificacao.findMany({
      where: {
        usuarioId,

        ...filtroAtiva(
          agora
        ),
      },

      orderBy: {
        criadoEm:
          'desc',
      },

      take:
        limite,

      include: {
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
      },
    });

  res.json(
    notificacoes.map((item) => item.tipo === 'convite_observador'
      ? { ...item, ticket: null }
      : item)
  );
}

export async function contarMinhasNaoLidas(
  req: Request,
  res: Response
) {
  const usuarioId =
    req.usuario!.sub;

  const agora =
    new Date();

  const resumo =
    await prisma.notificacao.aggregate({
      where: {
        usuarioId,
        lidaEm:
          null,

        ...filtroAtiva(
          agora
        ),
      },

      _count: {
        _all:
          true,
      },

      _min: {
        expiraEm:
          true,
      },
    });

  res.json({
    quantidade:
      resumo._count._all,

    /*
     * Permite que o header atualize o badge no instante em que
     * a próxima notificação temporária vencer, mesmo que o
     * usuário nunca tenha aberto o dropdown.
     */
    proximaExpiracaoEm:
      resumo._min.expiraEm,
  });
}

export async function marcarNotificacaoComoLida(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    !Number.isInteger(id) ||
    id <= 0
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const usuarioId =
    req.usuario!.sub;

  const agora =
    new Date();

  const resultado =
    await prisma.notificacao.updateMany({
      where: {
        id,
        usuarioId,
        lidaEm:
          null,
      },

      data: {
        lidaEm:
          agora,
      },
    });

  if (
    resultado.count === 0
  ) {
    const existe =
      await prisma.notificacao.findFirst({
        where: {
          id,
          usuarioId,
        },

        select: {
          id: true,
        },
      });

    if (!existe) {
      res.status(404).json({
        erro:
          'Notificação não encontrada',
      });

      return;
    }
  }

  const notificacao =
    await prisma.notificacao.findFirst({
      where: {
        id,
        usuarioId,
      },

      include: {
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
      },
    });

  res.json(
    notificacao
  );
}


export async function marcarNotificacoesDoTicketComoLidas(
  req: Request,
  res: Response
) {
  const ticketId =
    Number(
      req.params.ticketId
    );

  if (
    !Number.isInteger(ticketId) ||
    ticketId <= 0
  ) {
    res.status(400).json({
      erro:
        'ticketId inválido',
    });

    return;
  }

  const usuarioId =
    req.usuario!.sub;

  const agora =
    new Date();

  /*
   * Só alteramos notificações que já pertencem ao usuário
   * autenticado. Um ticketId arbitrário não alcança registros
   * de outro usuário.
   */
  const resultado =
    await prisma.notificacao.updateMany({
      where: {
        usuarioId,
        ticketId,
        lidaEm:
          null,
      },

      data: {
        lidaEm:
          agora,
      },
    });

  res.json({
    atualizadas:
      resultado.count,

    lidaEm:
      agora,
  });
}

export async function marcarTodasComoLidas(
  req: Request,
  res: Response
) {
  const usuarioId =
    req.usuario!.sub;

  const agora =
    new Date();

  const resultado =
    await prisma.notificacao.updateMany({
      where: {
        usuarioId,
        lidaEm:
          null,
      },

      data: {
        lidaEm:
          agora,
      },
    });

  res.json({
    atualizadas:
      resultado.count,
  });
}
