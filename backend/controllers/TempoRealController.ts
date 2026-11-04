import {
  Request,
  Response,
} from 'express';

import { prisma } from '../config/prisma.js';

import {
  arquivosRecebidos,
  limparUploadsTemporarios,
} from '../middlewares/UploadAnexo.js';

import {
  tipoRemetenteDoNivel,
} from '../services/Permissoes.js';

import {
  obterContextoTempoReal,
} from '../services/PermissoesSocket.js';

import {
  ErroValidacaoAnexo,
  validarAnexosTemporarios,
  type AnexoTemporarioValidado,
} from '../services/Anexo.js';

import {
  apagarAnexoPorChave,
  criarDestinoAnexo,
  moverArquivoParaDestino,
} from '../services/Storage.js';

import {
  emitirNovaMensagemTempoReal,
} from '../sockets/SocketHub.js';

class ErroMensagemTempoReal
  extends Error {
  constructor(
    public readonly status:
      403 | 404 | 409,
    mensagem: string
  ) {
    super(mensagem);
    this.name =
      'ErroMensagemTempoReal';
  }
}

type SessaoTravada = {
  id: number;
  status: string;
  solicitadoPorId: number;
  aceitaPorId: number | null;
};

type TicketTravado = {
  id: number;
  status: string;
  servidorId: number | null;
};

/**
 * POST /api/tickets/:ticketId/tempo-real/mensagens
 *
 * HTTP faz:
 * - autenticação/autorização;
 * - upload multipart;
 * - magic bytes;
 * - persistência de Mensagem + Anexo.
 *
 * Socket.IO faz apenas:
 * - broadcast da mensagem JÁ persistida.
 */
export async function enviarMensagemTempoReal(
  req: Request,
  res: Response
) {
  const ticketId =
    Number(
      req.params.ticketId
    );

  const arquivos =
    arquivosRecebidos(req);

  const limparTemporarios =
    async () => {
      await limparUploadsTemporarios(
        req
      );
    };

  if (
    !Number.isInteger(ticketId) ||
    ticketId <= 0
  ) {
    await limparTemporarios();

    res.status(400).json({
      erro:
        'ticketId inválido',
    });

    return;
  }

  const {
    conteudo,
  } = req.body as {
    conteudo: string;
  };

  const contexto =
    await obterContextoTempoReal(
      req.usuario!,
      ticketId
    );

  if (!contexto.ticket) {
    await limparTemporarios();

    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (!contexto.papel) {
    await limparTemporarios();

    res.status(403).json({
      erro:
        'Você não participa deste atendimento.',
    });

    return;
  }

  const ticket =
    contexto.ticket;

  if (
    ticket.servidorId === null ||
    (
      ticket.status !==
        'em_atendimento' &&
      ticket.status !==
        'respondido'
    )
  ) {
    await limparTemporarios();

    res.status(409).json({
      erro:
        'A conversa ao vivo não está disponível para este atendimento.',
    });

    return;
  }

  const sessao =
    await prisma.sessaoTempoReal.findFirst({
      where: {
        ticketId,
        status:
          'ativa',
      },

      orderBy: {
        solicitadaEm:
          'desc',
      },

      select: {
        id: true,
        solicitadoPorId: true,
        aceitaPorId: true,
      },
    });

  if (!sessao) {
    await limparTemporarios();

    res.status(409).json({
      erro:
        'A conversa ao vivo precisa estar ativa para enviar mensagens.',
    });

    return;
  }

  const participaDaSessao =
    sessao.solicitadoPorId ===
      req.usuario!.sub ||
    sessao.aceitaPorId ===
      req.usuario!.sub;

  if (!participaDaSessao) {
    await limparTemporarios();

    res.status(403).json({
      erro:
        'Você não participa desta sessão ao vivo.',
    });

    return;
  }

  /*
   * Só inspecionamos magic bytes depois de confirmar que o usuário
   * realmente participa da sessão ativa.
   */
  let anexosValidados:
    AnexoTemporarioValidado[];

  try {
    anexosValidados =
      await validarAnexosTemporarios(
        arquivos
      );
  } catch (erro) {
    await limparTemporarios();

    if (
      erro instanceof
      ErroValidacaoAnexo
    ) {
      res.status(415).json({
        erro:
          erro.message,
      });

      return;
    }

    console.error(
      'Erro ao validar anexos do tempo real:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível validar os anexos.',
    });

    return;
  }

  const chavesMovidas:
    string[] = [];

  let mensagem;

  try {
    mensagem =
      await prisma.$transaction(
        async (tx) => {
          /*
           * Serializa a mensagem com mudanças de estado do Ticket.
           * Se pendência/encerramento ganhar a corrida, esta requisição
           * verá o novo estado e não cria uma mensagem tardia.
           */
          const tickets =
            await tx.$queryRaw<
              TicketTravado[]
            >`
              SELECT
                "id",
                "status"::text AS "status",
                "servidorId"
              FROM "tickets"
              WHERE "id" = ${ticketId}
              FOR UPDATE
            `;

          const ticketAtual =
            tickets[0];

          if (!ticketAtual) {
            throw new ErroMensagemTempoReal(
              404,
              'Ticket não encontrado'
            );
          }

          if (
            ticketAtual.servidorId === null ||
            (
              ticketAtual.status !==
                'em_atendimento' &&
              ticketAtual.status !==
                'respondido'
            )
          ) {
            throw new ErroMensagemTempoReal(
              409,
              'A conversa ao vivo não está mais disponível para este atendimento.'
            );
          }

          /*
           * Trava a MESMA sessão que validamos acima.
           * O encerramento da sessão e o envio ficam serializados:
           * ou a mensagem entra enquanto ela está ativa, ou recebe 409.
           */
          const sessoes =
            await tx.$queryRaw<
              SessaoTravada[]
            >`
              SELECT
                "id",
                "status"::text AS "status",
                "solicitadoPorId",
                "aceitaPorId"
              FROM "sessoes_tempo_real"
              WHERE
                "id" = ${sessao.id}
                AND "ticketId" = ${ticketId}
              FOR UPDATE
            `;

          const sessaoAtual =
            sessoes[0];

          if (
            !sessaoAtual ||
            sessaoAtual.status !==
              'ativa'
          ) {
            throw new ErroMensagemTempoReal(
              409,
              'A conversa ao vivo foi encerrada antes do envio.'
            );
          }

          const aindaParticipa =
            sessaoAtual.solicitadoPorId ===
              req.usuario!.sub ||
            sessaoAtual.aceitaPorId ===
              req.usuario!.sub;

          if (!aindaParticipa) {
            throw new ErroMensagemTempoReal(
              403,
              'Você não participa desta sessão ao vivo.'
            );
          }

          const criada =
            await tx.mensagem.create({
              data: {
                ticketId,
                conteudo,
                usuarioId:
                  req.usuario!.sub,
                tipoRemetente:
                  tipoRemetenteDoNivel(
                    req.usuario!.nivel
                  ),
                canal:
                  'tempo_real',
              },
            });

          for (
            const anexo of
            anexosValidados
          ) {
            const destino =
              criarDestinoAnexo(
                ticketId,
                criada.id,
                anexo.extensao
              );

            await moverArquivoParaDestino(
              anexo.arquivo.path,
              destino
            );

            chavesMovidas.push(
              destino.chave
            );

            await tx.anexo.create({
              data: {
                mensagemId:
                  criada.id,
                nomeArquivo:
                  anexo.nomeArquivo,
                caminho:
                  destino.chave,
                tipoMime:
                  anexo.tipoMime,
                tamanho:
                  anexo.tamanho,
              },
            });
          }

          const completa =
            await tx.mensagem.findUnique({
              where: {
                id:
                  criada.id,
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

          if (!completa) {
            throw new Error(
              'Mensagem de tempo real criada não pôde ser relida.'
            );
          }

          return completa;
        }
      );

  } catch (erro) {
    const compensacoes =
      await Promise.allSettled(
        chavesMovidas.map(
          apagarAnexoPorChave
        )
      );

    for (
      const resultado of
      compensacoes
    ) {
      if (
        resultado.status ===
        'rejected'
      ) {
        console.error(
          'Falha ao compensar anexo do tempo real:',
          resultado.reason
        );
      }
    }

    await limparTemporarios();

    if (
      erro instanceof
      ErroMensagemTempoReal
    ) {
      res
        .status(erro.status)
        .json({
          erro:
            erro.message,
        });

      return;
    }

    console.error(
      'Erro ao persistir mensagem do tempo real:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível enviar a mensagem.',
    });

    return;
  }

  await limparTemporarios();

  /*
   * Banco/storage primeiro; Socket depois.
   * Falha no broadcast NÃO desfaz uma mensagem que já foi persistida.
   * O remetente ainda recebe a mensagem no HTTP 201 e o histórico a
   * recupera em um reconnect/reload.
   */
  try {
    await emitirNovaMensagemTempoReal(
      ticketId,
      mensagem
    );
  } catch (erro) {
    console.error(
      'Mensagem persistida, mas não foi possível emitir nova_mensagem:',
      erro
    );
  }

  res
    .status(201)
    .json(mensagem);
}
