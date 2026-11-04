import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';

import {
  alterarPapelNoNucleo,
  desvincularServidorDoNucleo,
  transferirTitularidadeNoNucleo,
  vincularServidorAoNucleo,
} from '../services/NucleoServidor.js';

// Vincula um servidor a um núcleo com um papel.
// [A4] 1 titular e <= 1 suplente por núcleo.
// [AC-027] não cria vínculos com núcleo/servidor inativo.
export async function vincularServidor(
  req: Request,
  res: Response
) {
  const nucleoId =
    Number(req.params.nucleoId);

  if (Number.isNaN(nucleoId)) {
    res.status(400).json({
      erro: 'nucleoId inválido',
    });
    return;
  }

  const {
    servidorId,
    papel,
  } = req.body;

  try {
    const resultado =
      await vincularServidorAoNucleo(
        nucleoId,
        servidorId,
        papel
      );

    if (!resultado.ok) {
      switch (resultado.motivo) {
        case 'nucleo_inexistente':
          res.status(404).json({
            erro:
              'Núcleo não encontrado',
          });
          return;

        case 'servidor_inexistente':
          res.status(404).json({
            erro:
              'Servidor não encontrado',
          });
          return;

        case 'nucleo_inativo':
          res.status(409).json({
            erro:
              'Não é possível vincular servidores a um núcleo inativo.',
          });
          return;

        case 'servidor_inativo':
          res.status(409).json({
            erro:
              'Não é possível vincular um servidor inativo. Reative o perfil primeiro.',
          });
          return;

        case 'papel_ocupado':
          res.status(409).json({
            erro:
              `Este núcleo já possui um ${papel}.`,
          });
          return;
      }
    }

    res
      .status(201)
      .json(resultado.vinculo);

  } catch (err: any) {
    /*
     * @@unique([nucleoId, servidorId])
     * continua sendo defesa do banco para vínculo duplicado.
     */
    if (err?.code === 'P2002') {
      res.status(409).json({
        erro:
          'Este servidor já está vinculado a este núcleo',
      });
      return;
    }

    console.error(err);

    res.status(500).json({
      erro:
        'Erro ao vincular servidor',
    });
  }
}

// Lista a equipe presente naquele núcleo.
export async function listarEquipeDoNucleo(
  req: Request,
  res: Response
) {
  const nucleoId =
    Number(req.params.nucleoId);

  if (Number.isNaN(nucleoId)) {
    res.status(400).json({
      erro: 'nucleoId inválido',
    });
    return;
  }

  const nucleo =
    await prisma.nucleo.findUnique({
      where: {
        id: nucleoId,
      },
    });

  if (!nucleo) {
    res.status(404).json({
      erro: 'Núcleo não encontrado',
    });
    return;
  }

  const equipe =
    await prisma.nucleoServidor.findMany({
      where: {
        nucleoId,
      },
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
    });

  res.json(equipe);
}

// Altera o papel de um servidor no núcleo.
export async function alterarPapel(
  req: Request,
  res: Response
) {
  const nucleoId =
    Number(req.params.nucleoId);

  const servidorId =
    Number(req.params.servidorId);

  if (
    Number.isNaN(nucleoId) ||
    Number.isNaN(servidorId)
  ) {
    res.status(400).json({
      erro:
        'nucleoId ou servidorId inválido',
    });
    return;
  }

  const {
    papel,
  } = req.body;

  const resultado =
    await alterarPapelNoNucleo(
      nucleoId,
      servidorId,
      papel
    );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case 'vinculo_inexistente':
        res.status(404).json({
          erro:
            'Vínculo não encontrado',
        });
        return;

      case 'nucleo_inativo':
        res.status(409).json({
          erro:
            'Não é possível alterar a equipe de um núcleo inativo.',
        });
        return;

      case 'servidor_inativo':
        res.status(409).json({
          erro:
            'Servidor inativo não pode ter seu papel alterado. Reative o perfil primeiro.',
        });
        return;

      case 'papel_ocupado':
        res.status(409).json({
          erro:
            `Este núcleo já possui um ${papel}.`,
        });
        return;

      case 'titular_nao_pode_ser_rebaixado':
        res.status(409).json({
          erro:
            'O titular atual não pode ser rebaixado diretamente. Transfira a titularidade para outro servidor primeiro.',
        });
        return;
    }
  }

  res.json(
    resultado.vinculo
  );
}

// Desvincula o servidor do núcleo.
export async function desvincularServidor(
  req: Request,
  res: Response
) {
  const nucleoId =
    Number(req.params.nucleoId);

  const servidorId =
    Number(req.params.servidorId);

  if (
    Number.isNaN(nucleoId) ||
    Number.isNaN(servidorId)
  ) {
    res.status(400).json({
      erro:
        'nucleoId ou servidorId inválido',
    });
    return;
  }

  const resultado =
    await desvincularServidorDoNucleo(
      nucleoId,
      servidorId
    );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case 'vinculo_inexistente':
        res.status(404).json({
          erro:
            'Vínculo não encontrado',
        });
        return;

      case 'titular_nao_pode_ser_desvinculado':
        res.status(409).json({
          erro:
            'O titular atual não pode ser desvinculado. Transfira a titularidade para outro servidor primeiro.',
        });
        return;

      case 'tickets_ativos':
        res.status(409).json({
          erro:
            'Não é possível desvincular: o servidor possui tickets ativos neste núcleo. Reatribua ou encerre antes.',
          ticketsAtivos:
            resultado.ticketsAtivos,
        });
        return;
    }
  }

  res.status(204).send();
}

// [AC-026] troca o titular de forma atômica.
// Por enquanto, a rota desta ação é admin-only.
export async function transferirTitularidade(
  req: Request,
  res: Response
) {
  const nucleoId =
    Number(req.params.nucleoId);

  if (Number.isNaN(nucleoId)) {
    res.status(400).json({
      erro: 'nucleoId inválido',
    });
    return;
  }

  const {
    novoTitularServidorId,
  } = req.body;

  const resultado =
    await transferirTitularidadeNoNucleo(
      nucleoId,
      novoTitularServidorId
    );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case 'nucleo_inexistente':
        res.status(404).json({
          erro:
            'Núcleo não encontrado',
        });
        return;

      case 'nucleo_inativo':
        res.status(409).json({
          erro:
            'Não é possível transferir a titularidade de um núcleo inativo.',
        });
        return;

      case 'sem_titular_atual':
        res.status(409).json({
          erro:
            'Este núcleo não possui titular atual. Regularize a chefia antes de realizar uma transferência.',
        });
        return;

      case 'novo_titular_nao_vinculado':
        res.status(409).json({
          erro:
            'O novo titular precisa estar vinculado ao núcleo antes da transferência.',
        });
        return;

      case 'novo_titular_inativo':
        res.status(409).json({
          erro:
            'O novo titular está inativo. Reative o servidor antes da transferência.',
        });
        return;
    }
  }

  res.json({
    mensagem:
      'Titularidade transferida com sucesso.',
    titularAnterior:
      resultado.titularAnterior,
    novoTitular:
      resultado.novoTitular,
  });
}
