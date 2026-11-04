import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';

import { travarEstruturaNucleo } from '../services/Locks.js';
import { obterServidorOperacional } from '../services/Servidor.js';
import { nucleosEmQueExerceChefia } from '../services/ChefeDeNucleo.js';


/**
 * Capacidades usadas pelo frontend de /nucleos e /servidores.
 *
 * - administrar cadastro institucional:
 *   admin OU quem exerce chefia ativa em qualquer núcleo;
 *
 * - gerenciar equipe:
 *   admin em todos; servidor apenas nos núcleos em que
 *   exerce chefia ativa;
 *
 * - transferir titularidade:
 *   permanece admin-only.
 */
export async function permissoesNucleos(
  req: Request,
  res: Response
) {
  if (req.usuario!.nivel === 'admin') {
    res.json({
      podeAdministrarNucleos: true,
      podeTransferirTitularidade: true,
      administraTodosOsNucleos: true,
      nucleosGerenciaveisEquipe: [],
    });
    return;
  }

  const servidor =
    await obterServidorOperacional(
      req.usuario!.sub
    );

  if (!servidor) {
    res.json({
      podeAdministrarNucleos: false,
      podeTransferirTitularidade: false,
      administraTodosOsNucleos: false,
      nucleosGerenciaveisEquipe: [],
    });
    return;
  }

  const nucleoIds =
    await nucleosEmQueExerceChefia(
      servidor.id
    );

  res.json({
    podeAdministrarNucleos:
      nucleoIds.length > 0,
    podeTransferirTitularidade:
      false,
    administraTodosOsNucleos:
      false,
    nucleosGerenciaveisEquipe:
      nucleoIds,
  });
}

export async function listarNucleos(_req: Request, res: Response) {
  const nucleos = await prisma.nucleo.findMany({
    orderBy: { nome: 'asc' },
    include: {
      servidores: {
        select: {
          id: true,
          nucleoId: true,
          servidorId: true,
          papel: true,
          servidor: {
            select: {
              id: true,
              cargo: true,
              ativo: true,
              disponibilidade: true,
              usuario: { select: { nome: true } },
            },
          },
        },
        orderBy: { papel: 'asc' },
      },
    },
  });

  res.json(nucleos);
}

export async function criarNucleo(req: Request, res: Response) {
  const {
    nome,
    sigla,
    email,
    descricao,
  } = req.body;

  try {
    const nucleo =
      await prisma.nucleo.create({
        data: {
          nome,
          sigla,
          email,
          descricao,
        },
      });

    res.status(201).json(nucleo);

  } catch (err: any) {
    if (err?.code === 'P2002') {
      res.status(409).json({
        erro:
          'Já existe um núcleo com essa sigla ou email',
      });
      return;
    }

    console.error(err);

    res.status(500).json({
      erro:
        'Erro ao criar núcleo',
    });
  }
}

export async function buscarNucleo(req: Request, res: Response) {
  const id =
    Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const nucleo =
    await prisma.nucleo.findUnique({
      where: { id },
    });

  if (!nucleo) {
    res.status(404).json({
      erro:
        'Núcleo não encontrado',
    });
    return;
  }

  res.json(nucleo);
}

// Atualização parcial dos dados descritivos.
export async function atualizarNucleo(
  req: Request,
  res: Response
) {
  const id =
    Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const {
    nome,
    sigla,
    email,
    descricao,
  } = req.body;

  try {
    const nucleo =
      await prisma.nucleo.update({
        where: { id },
        data: {
          nome,
          sigla,
          email,
          descricao,
        },
      });

    res.json(nucleo);

  } catch (err: any) {
    if (err?.code === 'P2025') {
      res.status(404).json({
        erro:
          'Núcleo não encontrado',
      });
      return;
    }

    if (err?.code === 'P2002') {
      res.status(409).json({
        erro:
          'Já existe um núcleo com essa sigla ou email',
      });
      return;
    }

    console.error(err);

    res.status(500).json({
      erro:
        'Erro ao atualizar núcleo',
    });
  }
}

// [A6] "excluir" = desativar.
// Pré-condição: núcleo vazio.
// [AC-027] desativação participa do mesmo lock
// estrutural usado pelas mutações de NucleoServidor.
export async function desativarNucleo(
  req: Request,
  res: Response
) {
  const id =
    Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const resultado =
    await prisma.$transaction(
      async (tx) => {
        /*
         * Se um vínculo já estiver sendo criado/alterado,
         * esperamos. Se a desativação vencer a corrida,
         * a operação posterior verá ativo=false.
         */
        await travarEstruturaNucleo(
          tx,
          id
        );

        const nucleo =
          await tx.nucleo.findUnique({
            where: { id },
          });

        if (!nucleo) {
          return {
            ok: false as const,
            motivo:
              'inexistente' as const,
          };
        }

        if (!nucleo.ativo) {
          return {
            ok: false as const,
            motivo:
              'ja_inativo' as const,
          };
        }

        const servidoresVinculados =
          await tx.nucleoServidor.count({
            where: {
              nucleoId: id,
            },
          });

        const ticketsEmAberto =
          await tx.ticket.count({
            where: {
              nucleoId: id,
              status: {
                notIn: [
                  'encerrado',
                  'cancelado',
                ],
              },
            },
          });

        if (
          servidoresVinculados > 0 ||
          ticketsEmAberto > 0
        ) {
          return {
            ok: false as const,
            motivo:
              'nucleo_em_uso' as const,
            servidoresVinculados,
            ticketsEmAberto,
          };
        }

        const atualizado =
          await tx.nucleo.update({
            where: { id },
            data: {
              ativo: false,
            },
          });

        return {
          ok: true as const,
          nucleo: atualizado,
        };
      }
    );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case 'inexistente':
        res.status(404).json({
          erro:
            'Núcleo não encontrado',
        });
        return;

      case 'ja_inativo':
        res.status(409).json({
          erro:
            'Núcleo já está inativo',
        });
        return;

      case 'nucleo_em_uso':
        res.status(409).json({
          erro:
            'Não é possível desativar: o núcleo possui servidores vinculados ou tickets em aberto',
          servidoresVinculados:
            resultado.servidoresVinculados,
          ticketsEmAberto:
            resultado.ticketsEmAberto,
        });
        return;
    }
  }

  res.json(
    resultado.nucleo
  );
}

export async function reativarNucleo(
  req: Request,
  res: Response
) {
  const id =
    Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const nucleo =
    await prisma.nucleo.findUnique({
      where: { id },
    });

  if (!nucleo) {
    res.status(404).json({
      erro:
        'Núcleo não encontrado',
    });
    return;
  }

  if (nucleo.ativo) {
    res.status(409).json({
      erro:
        'Núcleo já está ativo',
    });
    return;
  }

  const nucleoReativado =
    await prisma.nucleo.update({
      where: { id },
      data: {
        ativo: true,
      },
    });

  res.json(nucleoReativado);
}
