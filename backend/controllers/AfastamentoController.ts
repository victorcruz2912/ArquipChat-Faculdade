import {
  Request,
  Response,
} from 'express';

import { prisma } from '../config/prisma.js';

import {
  nucleosEmQueExerceChefia,
} from '../services/ChefeDeNucleo.js';

import {
  atualizarAfastamentoDoServidor,
  criarAfastamentoDoServidor,
  listarAfastamentosDoServidor,
  removerAfastamentoDoServidor,
} from '../services/Afastamento.js';


async function servidorDoUsuario(
  usuarioId: number
) {
  return prisma.servidor.findUnique({
    where: {
      usuarioId,
    },

    select: {
      id: true,
      ativo: true,
    },
  });
}

/**
 * Esta mesma permissão vale para leitura e escrita.
 *
 * A integridade temporal/atividade do alvo ainda é revalidada
 * pelo service dentro da transaction.
 */
async function podeGerenciarAfastamentos(
  req: Request,
  servidorAlvoId: number
): Promise<boolean> {
  if (
    req.usuario?.nivel ===
    'admin'
  ) {
    return true;
  }

  if (
    req.usuario?.nivel !==
    'servidor'
  ) {
    return false;
  }

  const requisitante =
    await servidorDoUsuario(
      req.usuario.sub
    );

  if (!requisitante?.ativo) {
    return false;
  }

  /*
   * Próprio afastamento.
   */
  if (
    requisitante.id ===
    servidorAlvoId
  ) {
    return true;
  }

  /*
   * Afastamento de servidor da equipe:
   * só núcleos onde o requisitante exerce chefia AGORA.
   */
  const nucleoIds =
    await nucleosEmQueExerceChefia(
      requisitante.id
    );

  if (
    nucleoIds.length === 0
  ) {
    return false;
  }

  const pertenceAEquipe =
    await prisma.nucleoServidor.findFirst({
      where: {
        servidorId:
          servidorAlvoId,

        nucleoId: {
          in:
            nucleoIds,
        },
      },

      select: {
        id: true,
      },
    });

  return !!pertenceAEquipe;
}

export async function listarAfastamentos(
  req: Request,
  res: Response
) {
  const servidorId =
    Number(
      req.params.servidorId
    );

  if (
    !Number.isInteger(
      servidorId
    ) ||
    servidorId <= 0
  ) {
    res.status(400).json({
      erro:
        'servidorId inválido',
    });

    return;
  }

  const servidor =
    await prisma.servidor.findUnique({
      where: {
        id:
          servidorId,
      },

      select: {
        id: true,
      },
    });

  if (!servidor) {
    res.status(404).json({
      erro:
        'Servidor não encontrado',
    });

    return;
  }

  if (
    !await podeGerenciarAfastamentos(
      req,
      servidorId
    )
  ) {
    res.status(403).json({
      erro:
        'Você não tem permissão para acessar os afastamentos deste servidor.',
    });

    return;
  }

  const afastamentos =
    await listarAfastamentosDoServidor(
      servidorId
    );

  res.json(
    afastamentos
  );
}

export async function criarAfastamento(
  req: Request,
  res: Response
) {
  const servidorId =
    Number(
      req.params.servidorId
    );

  if (
    !Number.isInteger(
      servidorId
    ) ||
    servidorId <= 0
  ) {
    res.status(400).json({
      erro:
        'servidorId inválido',
    });

    return;
  }

  const servidor =
    await prisma.servidor.findUnique({
      where: {
        id:
          servidorId,
      },

      select: {
        id: true,
      },
    });

  if (!servidor) {
    res.status(404).json({
      erro:
        'Servidor não encontrado',
    });

    return;
  }

  if (
    !await podeGerenciarAfastamentos(
      req,
      servidorId
    )
  ) {
    res.status(403).json({
      erro:
        'Você não tem permissão para registrar afastamento para este servidor.',
    });

    return;
  }

  const resultado =
    await criarAfastamentoDoServidor(
      servidorId,
      req.body
    );

  if (!resultado.ok) {
    switch (
      resultado.motivo
    ) {
      case 'servidor_inexistente':
        res.status(404).json({
          erro:
            'Servidor não encontrado',
        });
        return;

      case 'servidor_inativo':
        res.status(409).json({
          erro:
            'Não é possível registrar afastamento para um servidor inativo.',
        });
        return;

      case 'periodo_sobreposto':
        res.status(409).json({
          erro:
            'Este período se sobrepõe a outro afastamento já cadastrado.',
        });
        return;
    }
  }

  res
    .status(201)
    .json(
      resultado.afastamento
    );
}

export async function atualizarAfastamento(
  req: Request,
  res: Response
) {
  const afastamentoId =
    Number(
      req.params.afastamentoId
    );

  if (
    !Number.isInteger(
      afastamentoId
    ) ||
    afastamentoId <= 0
  ) {
    res.status(400).json({
      erro:
        'afastamentoId inválido',
    });

    return;
  }

  const atual =
    await prisma.afastamento.findUnique({
      where: {
        id:
          afastamentoId,
      },

      select: {
        servidorId: true,
      },
    });

  if (!atual) {
    res.status(404).json({
      erro:
        'Afastamento não encontrado',
    });

    return;
  }

  if (
    !await podeGerenciarAfastamentos(
      req,
      atual.servidorId
    )
  ) {
    res.status(403).json({
      erro:
        'Você não tem permissão para alterar este afastamento.',
    });

    return;
  }

  const resultado =
    await atualizarAfastamentoDoServidor(
      atual.servidorId,
      afastamentoId,
      req.body
    );

  if (!resultado.ok) {
    switch (
      resultado.motivo
    ) {
      case 'servidor_inexistente':
        res.status(404).json({
          erro:
            'Servidor não encontrado',
        });
        return;

      case 'servidor_inativo':
        res.status(409).json({
          erro:
            'Não é possível alterar afastamento de um servidor inativo.',
        });
        return;

      case 'afastamento_inexistente':
        res.status(404).json({
          erro:
            'Afastamento não encontrado',
        });
        return;

      case 'periodo_sobreposto':
        res.status(409).json({
          erro:
            'Este período se sobrepõe a outro afastamento já cadastrado.',
        });
        return;
    }
  }

  res.json(
    resultado.afastamento
  );
}

export async function removerAfastamento(
  req: Request,
  res: Response
) {
  const afastamentoId =
    Number(
      req.params.afastamentoId
    );

  if (
    !Number.isInteger(
      afastamentoId
    ) ||
    afastamentoId <= 0
  ) {
    res.status(400).json({
      erro:
        'afastamentoId inválido',
    });

    return;
  }

  const atual =
    await prisma.afastamento.findUnique({
      where: {
        id:
          afastamentoId,
      },

      select: {
        servidorId: true,
      },
    });

  if (!atual) {
    res.status(404).json({
      erro:
        'Afastamento não encontrado',
    });

    return;
  }

  if (
    !await podeGerenciarAfastamentos(
      req,
      atual.servidorId
    )
  ) {
    res.status(403).json({
      erro:
        'Você não tem permissão para excluir este afastamento.',
    });

    return;
  }

  const resultado =
    await removerAfastamentoDoServidor(
      atual.servidorId,
      afastamentoId
    );

  if (!resultado.ok) {
    res.status(404).json({
      erro:
        'Afastamento não encontrado',
    });

    return;
  }

  res
    .status(204)
    .send();
}
