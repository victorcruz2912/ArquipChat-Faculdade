import {
  Request,
  Response,
} from 'express';

import { prisma } from '../config/prisma.js';

export async function listarAssuntos(
  _req: Request,
  res: Response
) {
  const assuntos =
    await prisma.assunto.findMany({
      where: {
        ativo: true,
      },

      orderBy: {
        nome: 'asc',
      },

      include: {
        nucleo: {
          select: {
            id: true,
            sigla: true,
            nome: true,
            ativo: true,
          },
        },
      },
    });

  res.json(
    assuntos
  );
}
