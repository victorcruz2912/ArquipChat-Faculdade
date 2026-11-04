import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';

import type {
  StatusTicket,
} from '../generated/client.js';

import { obterServidorOperacional } from '../services/Servidor.js';
import {
  permissoesDoTicket,
  tipoRemetenteDoNivel,
} from '../services/Permissoes.js';
import { criarTicketComContexto } from '../services/TicketCriacao.js';
import { nucleosEmQueExerceChefia } from '../services/ChefeDeNucleo.js';
import { validarFiltroNucleo } from '../validators/FiltroNucleoValidator.js';

import {
  notificarRespostaTicket,
  notificarTicketAssumido,
  notificarObservadoresTicket,
  notificarTicketEncerrado,
  notificarTicketPendente,
  notificarTicketRetomado,
} from '../services/TicketNotificacoes.js';

import {
  invalidarSolicitacaoTempoReal,
} from '../services/Notificacoes.js';

import {
  emitirTicketCriado,
  emitirTicketAssumido,
  emitirTicketRespondido,
  emitirTicketRetomado,
  emitirTicketPendente,
  emitirTicketEncerrado,
  emitirTicketCancelado,
} from '../sockets/SocketFila.js';

import {
  arquivosRecebidos,
  limparUploadsTemporarios,
} from '../middlewares/UploadAnexo.js';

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


export async function criarTicket(
  req: Request,
  res: Response
) {
  const usuarioId =
    req.usuario!.sub;

  const arquivos =
    arquivosRecebidos(req);

  const limparTemporarios =
    async () => {
      await limparUploadsTemporarios(
        req
      );
    };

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
      'Erro ao validar documentos da solicitação:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível validar os documentos anexados.',
    });

    return;
  }

  let resultado;

  try {
    resultado =
      await criarTicketComContexto(
        usuarioId,
        req.body,
        anexosValidados
      );
  } catch (erro) {
    await limparTemporarios();

    console.error(
      'Erro ao criar ticket com documentos:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível criar o chamado.',
    });

    return;
  }

  if (resultado.ok === false) {
    await limparTemporarios();

    res
      .status(resultado.status)
      .json({
        erro:
          resultado.erro,
      });

    return;
  }

  await limparTemporarios();

  void emitirTicketCriado(
    resultado.ticket.id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:criado:',
        erro
      );
    }
  );

  res
    .status(201)
    .json(
      resultado.ticket
    );
}

export async function listarTickets(req: Request, res: Response) {
  const tickets = await prisma.ticket.findMany({
    orderBy: { criadoEm: 'desc' },   // mais recentes primeiro
  });
  res.json(tickets);
}

const STATUS_TICKET = ['em_analise', 'aberto', 'em_atendimento', 'respondido', 'pendente', 'encerrado', 'cancelado'] as const;

export async function listarMeusTickets(req: Request, res: Response) {
  const usuarioId = req.usuario!.sub; // do token — só vejo os MEUS

  const where: any = { usuarioId };

  const status = STATUS_TICKET.find((s) => s === req.query.status);
  if (status) {
    where.status = status;
  }

  const tickets = await prisma.ticket.findMany({
    where,
    orderBy: { criadoEm: 'desc' },
    include: {
      assunto: { select: { nome: true } },
      nucleo: { select: { sigla: true, nome: true } },
      servidor: { include: { usuario: { select: { nome: true } } } },
      usuario: { select: { nome: true } },
    },
  });

  res.json(tickets);
}

export async function listarTicketsAtendente(
  req: Request,
  res: Response
) {
  const filtro = validarFiltroNucleo(req.query.nucleoId);

  if (!filtro.valido) {
    res.status(400).json({
      erro: 'nucleoId deve ser um inteiro positivo válido',
    });
    return;
  }

  const nucleoIds =
    await nucleosDoRequisitante(
      req
    );

  if (
    nucleoIds &&
    nucleoIds.length === 0
  ) {
    res.json([]);
    return;
  }

  const where: any = {};

  const filtroNucleo = filtro.nucleoId;
  const temFiltroNucleo = filtroNucleo !== null;

  /*
   * A esteira "Em análise" é institucional:
   * - admin vê;
   * - servidor só vê se exerce alguma chefia ativa agora (A5).
   *
   * Isso mantém o GET /painel alinhado com a sala Socket
   * fila:analise. Assim um F5 não faz os tickets órfãos sumirem.
   */
  let podeVerAnalise =
    req.usuario!.nivel ===
    'admin';

  if (
    !podeVerAnalise &&
    req.usuario!.nivel ===
      'servidor'
  ) {
    const servidor =
      await obterServidorOperacional(
        req.usuario!.sub
      );

    if (servidor) {
      const chefiasAtivas =
        await nucleosEmQueExerceChefia(
          servidor.id
        );

      podeVerAnalise =
        chefiasAtivas.length > 0;
    }
  }

  if (nucleoIds) {
    if (temFiltroNucleo) {
      if (
        !nucleoIds.includes(
          filtroNucleo
        )
      ) {
        res.status(403).json({
          erro:
            'Você não tem acesso a este núcleo',
        });

        return;
      }

      /*
       * Quando o usuário pede um núcleo específico,
       * respeitamos o filtro explicitamente.
       * A esteira sem núcleo não entra nessa consulta.
       */
      where.nucleoId =
        filtroNucleo;

    } else if (
      podeVerAnalise
    ) {
      where.OR = [
        {
          nucleoId: {
            in:
              nucleoIds,
          },
        },
        {
          status:
            'em_analise',
          nucleoId:
            null,
        },
      ];

    } else {
      where.nucleoId = {
        in:
          nucleoIds,
      };
    }

  } else if (
    temFiltroNucleo
  ) {
    /*
     * Admin:
     * nucleoIds === null significa sem restrição estrutural.
     */
    where.nucleoId =
      filtroNucleo;
  }

  const tickets =
    await prisma.ticket.findMany({
      where,

      orderBy: {
        criadoEm:
          'desc',
      },

      include:
        INCLUDE_TICKET,
    });

  res.json(
    tickets
  );
}

export async function buscarTicket(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (
    !permissoes.podeVer
  ) {
    res.status(403).json({
      erro:
        'Você não tem acesso a este ticket',
    });

    return;
  }

  const ticket =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include: {
        assunto: {
          select: {
            id: true,
            nome: true,
            sistemaExterno: true,
          },
        },

        nucleo: {
          select: {
            id: true,
            sigla: true,
            nome: true,
          },
        },

        usuario: {
          select: {
            id: true,
            nome: true,
            email: true,
            afiliacao: true,
          },
        },

        servidor: {
          select: {
            id: true,
            cargo: true,

            usuario: {
              select: {
                id: true,
                nome: true,
                email: true,
              },
            },
          },
        },

        referenciasExternas: {
          orderBy: {
            criadoEm:
              'asc',
          },
        },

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

  /*
   * O registro existia quando a policy foi calculada.
   * Se ele sumiu neste intervalo, tratamos como 404.
   */
  if (!ticket) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  res.json(
    ticket
  );
}

export async function listarFila(
  req: Request,
  res: Response
) {
  const filtro = validarFiltroNucleo(req.query.nucleoId);

  if (!filtro.valido) {
    res.status(400).json({
      erro: 'nucleoId deve ser um inteiro positivo válido',
    });
    return;
  }

  const nucleoIds = await nucleosDoRequisitante(req);

  if (nucleoIds && nucleoIds.length === 0) {
    res.json([]);
    return;
  }

  const where: any = {
    status: 'aberto',
    servidorId: null,
  };

  const filtroNucleo = filtro.nucleoId;
  const temFiltroNucleo = filtroNucleo !== null;

  if (nucleoIds) {
    if (temFiltroNucleo) {
      if (!nucleoIds.includes(filtroNucleo)) {
        res.status(403).json({
          erro: 'Você não tem acesso a este núcleo',
        });
        return;
      }

      where.nucleoId = filtroNucleo;
    } else {
      where.nucleoId = { in: nucleoIds };
    }
  } else if (temFiltroNucleo) {
    where.nucleoId = filtroNucleo;
  }

  const tickets = await prisma.ticket.findMany({
    where,
    orderBy: { criadoEm: 'asc' },
    include: INCLUDE_TICKET,
  });

  res.json(tickets);
}

async function nucleosDoRequisitante(
  req: Request
): Promise<number[] | null> {
  if (
    req.usuario!.nivel ===
    'admin'
  ) {
    /*
     * null = admin sem restrição por núcleo.
     */
    return null;
  }

  if (
    req.usuario!.nivel !==
    'servidor'
  ) {
    return [];
  }

  const servidor =
    await prisma.servidor.findUnique({
      where: {
        usuarioId:
          req.usuario!.sub,
      },

      select: {
        ativo: true,

        nucleos: {
          select: {
            nucleoId: true,
          },
        },
      },
    });

  /*
   * Servidor inexistente ou inativo não possui capacidade
   * operacional para enxergar as filas.
   */
  if (
    !servidor?.ativo
  ) {
    return [];
  }

  return servidor.nucleos.map(
    (vinculo) =>
      vinculo.nucleoId
  );
}

const INCLUDE_TICKET = {
  assunto: { select: { nome: true } },
  nucleo: { select: { sigla: true, nome: true } },
  usuario: { select: { id: true, nome: true, afiliacao: true } },            // requerente (+id p/ "Você")
  servidor: { include: { usuario: { select: { id: true, nome: true } } } },   // atendente (+id p/ "Você")
} as const;

export async function assumirTicket(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (
    permissoes
      .servidorIdOperacional ===
    null
  ) {
    res.status(403).json({
      erro:
        'Seu perfil de servidor não está ativo para atendimento.',
    });

    return;
  }

  if (
    permissoes.ticket
      .nucleoId ===
    null
  ) {
    res.status(409).json({
      erro:
        'Este ticket ainda não está vinculado a um núcleo',
    });

    return;
  }

  if (
    !permissoes
      .ehEquipeDoNucleo
  ) {
    res.status(403).json({
      erro:
        'Você não pertence ao núcleo deste ticket',
    });

    return;
  }

  if (
    !permissoes
      .podeAssumir
  ) {
    res.status(409).json({
      erro:
        'Este ticket não está mais disponível na fila',
    });

    return;
  }

  const nucleoId =
    permissoes.ticket
      .nucleoId;

  const servidorId =
    permissoes
      .servidorIdOperacional;

  /*
   * A policy autoriza.
   * O updateMany ainda é a proteção concorrente definitiva.
   */
  const resultado =
    await prisma.$transaction(
      async (tx) => {
        const atualizacao =
          await tx.ticket.updateMany({
            where: {
              id,
              nucleoId,
              status:
                'aberto',
              servidorId:
                null,
            },

            data: {
              servidorId,
              status:
                'em_atendimento',
            },
          });

        if (
          atualizacao.count ===
          0
        ) {
          return {
            assumido:
              false as const,
          };
        }

        await tx.ticketServidor.create({
          data: {
            ticketId:
              id,

            servidorId,
          },
        });

        return {
          assumido:
            true as const,
        };
      }
    );

  if (
    !resultado.assumido
  ) {
    res.status(409).json({
      erro:
        'Este ticket não está mais disponível na fila',
    });

    return;
  }

  const atualizado =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include:
        INCLUDE_TICKET,
    });

  /*
   * O commit já aconteceu.
   * Socket é sincronização; não faz parte da atomicidade do banco.
   */
  void emitirTicketAssumido(
    id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:assumido:',
        erro
      );
    }
  );

  void notificarTicketAssumido(
    id,
    req.usuario!.sub
  ).catch(
    (erro) => {
      console.error(
        'Erro ao criar notificação de ticket assumido:',
        erro
      );
    }
  );

  void notificarObservadoresTicket(id, req.usuario!.sub, 'assumido').catch(erro => {
    console.error('Erro ao notificar observadores:', erro);
  });

  res.json(
    atualizado
  );
}

export async function cancelarTicket(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (
    !permissoes.ehDono
  ) {
    res.status(403).json({
      erro:
        'Apenas o requerente pode cancelar este ticket.',
    });

    return;
  }

  if (
    permissoes.ticket
      .status ===
    'cancelado'
  ) {
    res.status(409).json({
      erro:
        'Este ticket já está cancelado.',
    });

    return;
  }

  if (
    permissoes.ticket
      .status ===
    'encerrado'
  ) {
    res.status(409).json({
      erro:
        'Um ticket encerrado não pode ser cancelado.',
    });

    return;
  }

  if (
    !permissoes
      .podeCancelar
  ) {
    res.status(409).json({
      erro:
        'Este atendimento já foi iniciado e não pode mais ser cancelado.',
    });

    return;
  }

  const agora =
    new Date();

  const resultado =
    await prisma.ticket.updateMany({
      where: {
        id,

        usuarioId:
          req.usuario!.sub,

        status: {
          in: [
            'em_analise',
            'aberto',
          ],
        },

        servidorId:
          null,
      },

      data: {
        status:
          'cancelado',

        canceladoEm:
          agora,
      },
    });

  if (
    resultado.count ===
    0
  ) {
    res.status(409).json({
      erro:
        'O ticket mudou de estado e não pode mais ser cancelado.',
    });

    return;
  }

  const atualizado =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include:
        INCLUDE_TICKET,
    });

  void emitirTicketCancelado(
    id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:cancelado:',
        erro
      );
    }
  );

  res.json(
    atualizado
  );
}

export async function encerrarTicket(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  const ticket =
    permissoes.ticket;

  if (
    ticket.status ===
    'encerrado'
  ) {
    res.status(409).json({
      erro:
        'Este ticket já está encerrado.',
    });

    return;
  }

  if (
    ticket.status ===
    'cancelado'
  ) {
    res.status(409).json({
      erro:
        'Um ticket cancelado não pode ser encerrado.',
    });

    return;
  }

  if (
    ticket.servidorId ===
    null
  ) {
    res.status(409).json({
      erro:
        'Este atendimento ainda não foi assumido. O requerente pode cancelá-lo.',
    });

    return;
  }

  if (
    !permissoes
      .podeEncerrar
  ) {
    const estadoEncerravel =
      ticket.status ===
        'em_atendimento' ||
      ticket.status ===
        'respondido' ||
      ticket.status ===
        'pendente';

    if (
      !estadoEncerravel
    ) {
      res.status(409).json({
        erro:
          'Este ticket não pode ser encerrado no estado atual.',
      });

      return;
    }

    res.status(403).json({
      erro:
        'Você não tem permissão para encerrar este ticket.',
    });

    return;
  }

  const encerradoPor =
    permissoes.ehDono
      ? 'usuario'
      : permissoes.ehAdmin
        ? 'admin'
        : 'servidor';

  const agora =
    new Date();

  const resultado =
    await prisma.$transaction(
      async (tx) => {
        const atualizado =
          await tx.ticket.updateMany({
            where: {
              id,
              servidorId:
                ticket.servidorId,

              status: {
                in: [
                  'em_atendimento',
                  'respondido',
                  'pendente',
                ],
              },
            },

            data: {
              status:
                'encerrado',

              encerradoEm:
                agora,

              encerradoPor,
            },
          });

        if (
          atualizado.count ===
          0
        ) {
          return false;
        }

        /*
         * Finalizar ticket também finaliza qualquer live
         * solicitada/ativa. Evita deixar o atendente "ocupado".
         */
        await tx.sessaoTempoReal.updateMany({
          where: {
            ticketId:
              id,

            status: {
              in: [
                'solicitada',
                'ativa',
              ],
            },
          },

          data: {
            status:
              'encerrada',

            encerradaEm:
              agora,
          },
        });

        return true;
      }
    );

  if (!resultado) {
    res.status(409).json({
      erro:
        'O ticket mudou de estado ou responsável e não pode mais ser encerrado.',
    });

    return;
  }

  const atualizado =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include:
        INCLUDE_TICKET,
    });

  void emitirTicketEncerrado(
    id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:encerrado:',
        erro
      );
    }
  );

  void notificarTicketEncerrado(
    id,
    req.usuario!.sub
  ).catch(
    (erro) => {
      console.error(
        'Erro ao criar notificação de ticket encerrado:',
        erro
      );
    }
  );

  void notificarObservadoresTicket(id, req.usuario!.sub, 'encerrado').catch(erro => {
    console.error('Erro ao notificar observadores:', erro);
  });

  void invalidarSolicitacaoTempoReal(
    id,
    'ticket_indisponivel'
  ).catch(
    (erro) => {
      console.error(
        'Erro ao invalidar notificação de tempo real:',
        erro
      );
    }
  );

  res.json(
    atualizado
  );
}

export async function responderTicket(
  req: Request,
  res: Response
) {
  const ticketId =
    Number(
      req.params.id
    );

  const arquivos =
    arquivosRecebidos(req);

  /*
   * Qualquer saída antes da persistência precisa remover a quarentena.
   */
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
        'id inválido',
    });

    return;
  }

  const {
    conteudo,
  } =
    req.body as {
      conteudo: string;
    };

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      ticketId
    );

  if (!permissoes) {
    await limparTemporarios();

    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  const ticket =
    permissoes.ticket;

  if (
    ticket.servidorId ===
    null
  ) {
    await limparTemporarios();

    res.status(409).json({
      erro:
        'Este atendimento ainda não foi assumido por um servidor.',
    });

    return;
  }

  if (
    ticket.status ===
      'encerrado' ||
    ticket.status ===
      'cancelado'
  ) {
    await limparTemporarios();

    res.status(409).json({
      erro:
        'Este atendimento está finalizado.',
    });

    return;
  }

  if (
    !permissoes
      .podeResponder
  ) {
    await limparTemporarios();

    res.status(403).json({
      erro:
        'Você não pode responder este ticket',
    });

    return;
  }

  /*
   * Só validamos magic bytes depois de confirmar que o usuário
   * realmente pode responder ao ticket.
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
      'Erro ao validar anexos:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível validar os anexos.',
    });

    return;
  }

  const ehLadoServidor =
    permissoes
      .ehServidorResponsavel ||
    permissoes
      .ehAdmin;

  let novoStatus: StatusTicket =
    ticket.status;

  /*
   * Gangorra principal.
   */
  if (
    ticket.status ===
      'em_atendimento' &&
    ehLadoServidor
  ) {
    novoStatus =
      'respondido';

  } else if (
    ticket.status ===
      'respondido' &&
    permissoes.ehDono
  ) {
    novoStatus =
      'em_atendimento';

  } else if (
    ticket.status ===
      'pendente'
  ) {
    /*
     * Qualquer nova interação válida retoma o atendimento.
     * Se o servidor quiser responder e devolver a bola ao cidadão,
     * pode retomar e depois responder normalmente.
     */
    novoStatus =
      'em_atendimento';
  }

  /*
   * O Prisma consegue dar rollback no banco, mas não no filesystem.
   * Registramos cada chave que já foi movida para poder compensar
   * caso a transação falhe antes do commit.
   */
  const chavesMovidas:
    string[] = [];

  let mensagem;

  try {
    mensagem =
      await prisma.$transaction(
        async (tx) => {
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
                  'assincrono',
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

          if (
            novoStatus !==
            ticket.status
          ) {
            await tx.ticket.update({
              where: {
                id:
                  ticketId,
              },

              data: {
                status:
                  novoStatus,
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
              'Mensagem criada não pôde ser relida na transação.'
            );
          }

          return completa;
        }
      );

  } catch (erro) {
    /*
     * Compensação do filesystem: o rollback do Prisma não apaga
     * arquivos que já foram movidos para o destino definitivo.
     */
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
          'Falha ao compensar arquivo de anexo:',
          resultado.reason
        );
      }
    }

    await limparTemporarios();

    console.error(
      'Erro ao persistir resposta com anexos:',
      erro
    );

    res.status(500).json({
      erro:
        'Não foi possível enviar a resposta.',
    });

    return;
  }

  /*
   * Para anexos movidos, os caminhos temporários já não existem.
   * A limpeza usa rm(force), portanto continua segura/idempotente.
   */
  await limparTemporarios();

  if (
    novoStatus ===
    'respondido'
  ) {
    void emitirTicketRespondido(
      ticketId
    ).catch(
      (erro) => {
        console.error(
          'Erro ao emitir ticket:respondido:',
          erro
        );
      }
    );

  } else if (
    novoStatus ===
      'em_atendimento' &&
    novoStatus !==
      ticket.status
  ) {
    void emitirTicketRetomado(
      ticketId
    ).catch(
      (erro) => {
        console.error(
          'Erro ao emitir ticket:retomado:',
          erro
        );
      }
    );
  }

  /*
   * A resposta assíncrona notifica a contraparte,
   * mas NÃO atualiza automaticamente a conversa aberta.
   *
   * A mensagem já está persistida no banco; o destinatário
   * a verá ao entrar/recarregar o ticket.
   */
  void notificarRespostaTicket(
    ticketId,
    req.usuario!.sub
  ).catch(
    (erro) => {
      console.error(
        'Erro ao criar notificação de nova resposta:',
        erro
      );
    }
  );

  void notificarObservadoresTicket(ticketId, req.usuario!.sub, 'resposta').catch(erro => {
    console.error('Erro ao notificar observadores:', erro);
  });

  res
    .status(201)
    .json(
      mensagem
    );
}


/**
 * pendente = atendimento travado por terceiro/processo externo.
 *
 * Só o servidor responsável coloca o ticket nesse estado.
 */
export async function marcarTicketPendente(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (
    !permissoes
      .podeMarcarPendente
  ) {
    res.status(403).json({
      erro:
        'Somente o atendente responsável pode marcar este ticket como pendente.',
    });

    return;
  }

  const agora =
    new Date();

  const alterado =
    await prisma.$transaction(
      async (tx) => {
        const resultado =
          await tx.ticket.updateMany({
            where: {
              id,

              servidorId:
                permissoes
                  .servidorIdOperacional,

              status: {
                in: [
                  'em_atendimento',
                  'respondido',
                ],
              },
            },

            data: {
              status:
                'pendente',
            },
          });

        if (
          resultado.count ===
          0
        ) {
          return false;
        }

        await tx.sessaoTempoReal.updateMany({
          where: {
            ticketId:
              id,

            status: {
              in: [
                'solicitada',
                'ativa',
              ],
            },
          },

          data: {
            status:
              'encerrada',

            encerradaEm:
              agora,
          },
        });

        return true;
      }
    );

  if (!alterado) {
    res.status(409).json({
      erro:
        'O ticket mudou de estado e não pode ser marcado como pendente.',
    });

    return;
  }

  const atualizado =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include:
        INCLUDE_TICKET,
    });

  void emitirTicketPendente(
    id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:pendente:',
        erro
      );
    }
  );

  void notificarTicketPendente(
    id,
    req.usuario!.sub
  ).catch(
    (erro) => {
      console.error(
        'Erro ao criar notificação de ticket pendente:',
        erro
      );
    }
  );

  void notificarObservadoresTicket(id, req.usuario!.sub, 'pendente').catch(erro => {
    console.error('Erro ao notificar observadores:', erro);
  });

  void invalidarSolicitacaoTempoReal(
    id,
    'ticket_indisponivel'
  ).catch(
    (erro) => {
      console.error(
        'Erro ao invalidar notificação de tempo real:',
        erro
      );
    }
  );

  res.json(
    atualizado
  );
}


/**
 * Retomada explícita do atendimento após pendência.
 */
export async function retomarTicket(
  req: Request,
  res: Response
) {
  const id =
    Number(
      req.params.id
    );

  if (
    Number.isNaN(id)
  ) {
    res.status(400).json({
      erro:
        'id inválido',
    });

    return;
  }

  const permissoes =
    await permissoesDoTicket(
      req.usuario!,
      id
    );

  if (!permissoes) {
    res.status(404).json({
      erro:
        'Ticket não encontrado',
    });

    return;
  }

  if (
    !permissoes
      .podeRetomar
  ) {
    res.status(403).json({
      erro:
        'Somente o atendente responsável pode retomar este ticket.',
    });

    return;
  }

  const resultado =
    await prisma.ticket.updateMany({
      where: {
        id,

        servidorId:
          permissoes
            .servidorIdOperacional,

        status:
          'pendente',
      },

      data: {
        status:
          'em_atendimento',
      },
    });

  if (
    resultado.count ===
    0
  ) {
    res.status(409).json({
      erro:
        'O ticket mudou de estado e não pode mais ser retomado.',
    });

    return;
  }

  const atualizado =
    await prisma.ticket.findUnique({
      where: {
        id,
      },

      include:
        INCLUDE_TICKET,
    });

  void emitirTicketRetomado(
    id
  ).catch(
    (erro) => {
      console.error(
        'Erro ao emitir ticket:retomado:',
        erro
      );
    }
  );

  void notificarTicketRetomado(
    id,
    req.usuario!.sub
  ).catch(
    (erro) => {
      console.error(
        'Erro ao criar notificação de ticket retomado:',
        erro
      );
    }
  );

  void notificarObservadoresTicket(id, req.usuario!.sub, 'retomado').catch(erro => {
    console.error('Erro ao notificar observadores:', erro);
  });

  res.json(
    atualizado
  );
}

