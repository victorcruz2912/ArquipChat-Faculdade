import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import bcrypt from 'bcryptjs';

import { nucleosEmQueExerceChefia } from '../services/ChefeDeNucleo.js';
import { obterServidorOperacional } from '../services/Servidor.js';
import { travarEstruturaServidor } from '../services/Locks.js';

// AC-032: o diretório de equipe não precisa expor o objeto inteiro do banco.
// Matrícula só é necessária na interface de gerenciamento administrativo.
const SERVIDOR_RESUMO_SELECT = {
  id: true,
  usuarioId: true,
  cargo: true,
  ativo: true,
  disponibilidade: true,
  usuario: { select: { nome: true, email: true } },
  nucleos: {
    select: {
      nucleoId: true,
      servidorId: true,
      papel: true,
      nucleo: { select: { id: true, nome: true, sigla: true } },
    },
  },
} as const;

const SERVIDOR_DETALHE_SELECT = {
  id: true,
  usuarioId: true,
  cargo: true,
  matricula: true,
  ativo: true,
  disponibilidade: true,
  usuario: {
    select: {
      id: true,
      nome: true,
      email: true,
      afiliacao: true,
      nivel: true,
    },
  },
} as const;

export async function listarServidores(req: Request, res: Response) {
  const administrando = req.usuario!.nivel === 'admin';
  const servidores = await prisma.servidor.findMany({
    orderBy: { id: 'asc' },
    select: {
      ...SERVIDOR_RESUMO_SELECT,
      ...(administrando ? { matricula: true as const } : {}),
    },
  });
  res.json(servidores);
}

// [A1] servidor nasce junto de um Usuario nivel=servidor — os dois na MESMA transação.
export async function criarServidor(req: Request, res: Response) {
  const { nome, email, senha, cargo, matricula, afiliacao } = req.body;
  const senhaHash = await bcrypt.hash(senha, 10);

  try {
    const resultado = await prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: { nome, email, senha: senhaHash, nivel: 'servidor', afiliacao },
        select: {
          id: true,
          nome: true,
          email: true,
          nivel: true,
          afiliacao: true,
        },
      });
      const servidor = await tx.servidor.create({
        data: { usuarioId: usuario.id, cargo, matricula },
      });
      return { usuario, servidor };
    });

    res.status(201).json(resultado);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      res.status(409).json({ erro: 'email ou matrícula já cadastrados' });
      return;
    }

    console.error(err);
    res.status(500).json({ erro: 'Erro ao criar servidor' });
  }
}

export async function buscarServidor(req: Request, res: Response) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({ erro: 'id inválido' });
    return;
  }

  const servidor = await prisma.servidor.findUnique({
    where: { id },
    select: SERVIDOR_DETALHE_SELECT,
  });

  if (!servidor) {
    res.status(404).json({ erro: 'Servidor não encontrado' });
    return;
  }

  // AC-030: perfis completos apenas para a própria pessoa ou administração.
  // A consulta de diretório da equipe segue disponível em GET /servidores.
  if (req.usuario!.nivel !== 'admin' && servidor.usuarioId !== req.usuario!.sub) {
    res.status(403).json({ erro: 'Sem permissão para consultar este perfil de servidor' });
    return;
  }

  res.json(servidor);
}

// Perfil do servidor logado (usado pelo painel: id, disponibilidade, núcleos)
export async function meuPerfilServidor(req: Request, res: Response) {
  const servidor = await prisma.servidor.findUnique({
    where: { usuarioId: req.usuario!.sub },
    include: {
      nucleos: {
        include: {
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

  if (!servidor) {
    res.status(404).json({
      erro:
        'Você não possui um perfil de servidor.',
    });
    return;
  }

  res.json(servidor);
}

export async function atualizarServidor(req: Request, res: Response) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({ erro: 'id inválido' });
    return;
  }

  const { cargo, matricula } = req.body;

  try {
    const servidor = await prisma.servidor.update({
      where: { id },
      data: { cargo, matricula },
      select: SERVIDOR_DETALHE_SELECT,
    });

    res.json(servidor);
  } catch (err: any) {
    if (err?.code === 'P2025') {
      res.status(404).json({
        erro: 'Servidor não encontrado',
      });
      return;
    }

    if (err?.code === 'P2002') {
      res.status(409).json({
        erro: 'matrícula já cadastrada',
      });
      return;
    }

    console.error(err);
    res.status(500).json({
      erro: 'Erro ao atualizar servidor',
    });
  }
}

// Autorização: própria, admin, ou quem exerce chefia ATIVA do núcleo do alvo.
// [AC-022] suplente só exerce chefia durante afastamento vigente do titular.
// [AC-023] servidor inativo não possui capacidade operacional.
// [AC-027] disponibilidade e desativação compartilham o lock estrutural do servidor.
export async function alterarDisponibilidade(
  req: Request,
  res: Response
) {
  const alvoId = Number(req.params.id);

  if (Number.isNaN(alvoId)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const { disponibilidade } = req.body;

  /*
   * A autorização é resolvida antes da transaction.
   * A condição estrutural "continua ativo?" é revalidada
   * depois do lock, imediatamente antes do update.
   */
  const alvo =
    await prisma.servidor.findUnique({
      where: { id: alvoId },
    });

  if (!alvo) {
    res.status(404).json({
      erro: 'Servidor não encontrado',
    });
    return;
  }

  let permitido = false;

  if (req.usuario!.nivel === 'admin') {
    permitido = true;

  } else if (req.usuario!.nivel === 'servidor') {
    const requisitante =
      await obterServidorOperacional(
        req.usuario!.sub
      );

    if (requisitante) {
      if (requisitante.id === alvoId) {
        permitido = true;

      } else {
        const nucleoIds =
          await nucleosEmQueExerceChefia(
            requisitante.id
          );

        if (nucleoIds.length > 0) {
          const alvoNoNucleo =
            await prisma.nucleoServidor.findFirst({
              where: {
                servidorId: alvoId,
                nucleoId: {
                  in: nucleoIds,
                },
              },
            });

          permitido = !!alvoNoNucleo;
        }
      }
    }
  }

  if (!permitido) {
    res.status(403).json({
      erro:
        'Você não tem permissão para alterar esta disponibilidade',
    });
    return;
  }

  const resultado =
    await prisma.$transaction(
      async (tx) => {
        await travarEstruturaServidor(
          tx,
          alvoId
        );

        const atual =
          await tx.servidor.findUnique({
            where: { id: alvoId },
          });

        if (!atual) {
          return {
            ok: false as const,
            motivo:
              'inexistente' as const,
          };
        }

        if (!atual.ativo) {
          return {
            ok: false as const,
            motivo:
              'inativo' as const,
          };
        }

        const atualizado =
          await tx.servidor.update({
            where: { id: alvoId },
            data: { disponibilidade },
          });

        return {
          ok: true as const,
          servidor: atualizado,
        };
      }
    );

  if (!resultado.ok) {
    if (resultado.motivo === 'inexistente') {
      res.status(404).json({
        erro: 'Servidor não encontrado',
      });
      return;
    }

    if (resultado.motivo === 'inativo') {
      res.status(409).json({
        erro:
          'Servidor inativo não pode alterar disponibilidade. Reative o perfil primeiro.',
      });
      return;
    }
  }

  res.json(resultado.servidor);
}

// [A6] desativar = soft delete.
// [AC-024] não permite titular/suplente inativo ocupando papel de chefia.
// [AC-027] participa do mesmo lock estrutural usado por vínculos/papéis.
export async function desativarServidor(
  req: Request,
  res: Response
) {
  const id = Number(req.params.id);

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
         * Se uma promoção/vinculação já estiver usando este
         * servidor, esperamos. Se a desativação chegar primeiro,
         * a operação estrutural posterior verá ativo=false.
         */
        await travarEstruturaServidor(
          tx,
          id
        );

        const servidor =
          await tx.servidor.findUnique({
            where: { id },
          });

        if (!servidor) {
          return {
            ok: false as const,
            motivo:
              'inexistente' as const,
          };
        }

        if (!servidor.ativo) {
          return {
            ok: false as const,
            motivo:
              'ja_inativo' as const,
          };
        }

        const ticketsAtivos =
          await tx.ticket.count({
            where: {
              servidorId: id,
              status: {
                notIn: [
                  'encerrado',
                  'cancelado',
                ],
              },
            },
          });

        if (ticketsAtivos > 0) {
          return {
            ok: false as const,
            motivo:
              'tickets_ativos' as const,
            ticketsAtivos,
          };
        }

        /*
         * AC-024:
         * o organograma não é alterado silenciosamente.
         */
        const chefias =
          await tx.nucleoServidor.findMany({
            where: {
              servidorId: id,
              papel: {
                in: [
                  'titular',
                  'suplente',
                ],
              },
            },
            select: {
              papel: true,
              nucleo: {
                select: {
                  id: true,
                  sigla: true,
                  nome: true,
                },
              },
            },
          });

        if (chefias.length > 0) {
          return {
            ok: false as const,
            motivo:
              'ocupa_chefia' as const,
            chefias,
          };
        }

        const atualizado =
          await tx.servidor.update({
            where: { id },
            data: {
              ativo: false,
              disponibilidade:
                'ausente',
            },
          });

        return {
          ok: true as const,
          servidor: atualizado,
        };
      }
    );

  if (!resultado.ok) {
    switch (resultado.motivo) {
      case 'inexistente':
        res.status(404).json({
          erro:
            'Servidor não encontrado',
        });
        return;

      case 'ja_inativo':
        res.status(409).json({
          erro:
            'Servidor já está inativo',
        });
        return;

      case 'tickets_ativos':
        res.status(409).json({
          erro:
            'Não é possível desativar: o servidor possui tickets ativos. Reatribua ou encerre os chamados antes.',
          ticketsAtivos:
            resultado.ticketsAtivos,
        });
        return;

      case 'ocupa_chefia':
        res.status(409).json({
          erro:
            'Não é possível desativar enquanto o servidor ocupar papel de titular ou suplente. Reorganize a chefia dos núcleos primeiro.',
          chefias:
            resultado.chefias,
        });
        return;
    }
  }

  res.json(
    resultado.servidor
  );
}

export async function reativarServidor(
  req: Request,
  res: Response
) {
  const id = Number(req.params.id);

  if (Number.isNaN(id)) {
    res.status(400).json({
      erro: 'id inválido',
    });
    return;
  }

  const servidor =
    await prisma.servidor.findUnique({
      where: { id },
    });

  if (!servidor) {
    res.status(404).json({
      erro: 'Servidor não encontrado',
    });
    return;
  }

  if (servidor.ativo) {
    res.status(409).json({
      erro: 'Servidor já está ativo',
    });
    return;
  }

  const servidorReativado =
    await prisma.servidor.update({
      where: { id },
      data: {
        ativo: true,
        // disponibilidade permanece "ausente"
        // até o servidor se declarar disponível.
      },
    });

  res.json(servidorReativado);
}
