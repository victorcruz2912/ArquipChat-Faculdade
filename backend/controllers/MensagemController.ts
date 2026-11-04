import {
  Request,
  Response,
} from 'express';

import {
  prisma,
} from '../config/prisma.js';

import {
  permissoesDoTicket,
} from '../services/Permissoes.js';

import { janelasHistoricoTempoReal } from '../services/PermissoesTempoReal.js';

/**
 * Histórico de mensagens do Ticket.
 *
 * Regra:
 * - sem ?canal -> assincrono;
 * - ?canal=assincrono -> assincrono;
 * - ?canal=tempo_real -> tempo_real, mas apenas para participante do live.
 */
export async function listarMensagensDoTicket(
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

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      ticketId
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (req.query.canal !== 'tempo_real' && !permissoes.podeVer) {
    res.status(403).json({
      erro:
        'Você não tem acesso a este ticket',
    });

    return;
  }

  const canalQuery =
    req.query.canal;

  if (
    canalQuery !== undefined &&
    canalQuery !== 'assincrono' &&
    canalQuery !== 'tempo_real'
  ) {
    res.status(400).json({
      erro:
        'canal inválido',
    });

    return;
  }

  const canal:
    'assincrono' |
    'tempo_real' =
      canalQuery ===
        'tempo_real'
        ? 'tempo_real'
        : 'assincrono';

  const janelas = canal === 'tempo_real'
    ? await janelasHistoricoTempoReal(req.usuario!, ticketId)
    : [];

  if (canal === 'tempo_real') {
    if (janelas.length === 0) {
      res.status(403).json({
        erro: 'Você não possui acesso ao histórico privado desta conversa.',
      });
      return;
    }
  }

  const mensagens =
    await prisma.mensagem.findMany({
      where: {
        ticketId,
        canal,
        ...(canal === 'tempo_real' ? {
          OR: janelas.map(({ inicio, fim }) => ({
            criadoEm: {
              gte: inicio,
              ...(fim ? { lte: fim } : {}),
            },
          })),
        } : {}),
      },

      orderBy: {
        criadoEm:
          'asc',
      },

      include: {
        anexos: {
          select: {
            id: true,
            nomeArquivo: true,
            tipoMime: true,
            tamanho: true,
            criadoEm: true,
          },

          orderBy: {
            criadoEm:
              'asc',
          },
        },
      },
    });

  res.json(
    mensagens
  );
}

/**
 * PATCH /api/tickets/:ticketId/mensagens/vistas
 *
 * Confirma explicitamente a leitura das mensagens assíncronas já
 * apresentadas ao destinatário. GET /mensagens permanece sem efeitos
 * colaterais. O cursor evita marcar como vistas mensagens que chegarem
 * depois do carregamento que originou a confirmação.
 *
 * A coluna vistoEm é por mensagem (não por leitor). Apenas o titular
 * destinatário a modifica: dono lê mensagens de servidor/sistema;
 * responsável lê as mensagens do cidadão. Observadores, colegas do
 * núcleo e administradores que não sejam destinatários não confirmam.
 */
export async function confirmarLeituraMensagensDoTicket(
  req: Request,
  res: Response
) {
  const ticketId = Number(req.params.ticketId);
  const ateMensagemId = req.body?.ateMensagemId;

  if (!Number.isSafeInteger(ticketId) || ticketId <= 0) {
    res.status(400).json({ erro: 'ticketId inválido' });
    return;
  }

  if (!Number.isSafeInteger(ateMensagemId) || ateMensagemId <= 0) {
    res.status(400).json({ erro: 'ateMensagemId deve ser um inteiro positivo' });
    return;
  }

  const permissoes = await permissoesDoTicket(req.usuario!, ticketId);

  if (!permissoes) {
    res.status(404).json({ erro: 'Ticket não encontrado' });
    return;
  }

  if (!permissoes.podeVer ||
      (!permissoes.ehDono && !permissoes.ehServidorResponsavel)) {
    res.status(403).json({ erro: 'Sem permissão para confirmar leitura' });
    return;
  }

  const vistoEm = new Date();
  const resultado = await prisma.mensagem.updateMany({
    where: {
      ticketId,
      canal: 'assincrono',
      id: { lte: ateMensagemId },
      vistoEm: null,
      tipoRemetente: permissoes.ehDono
        ? { in: ['servidor', 'sistema'] }
        : 'usuario',
    },
    data: { vistoEm },
  });

  res.json({
    atualizadas: resultado.count,
    vistoEm: vistoEm.toISOString(),
    ateMensagemId,
  });
}
