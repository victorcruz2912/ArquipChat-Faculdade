import {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  criarTicketSchema,
} from './TicketValidator.js';

import {
  limparUploadsTemporarios,
} from '../middlewares/UploadAnexo.js';

function normalizarReferenciaExterna(
  valor: unknown
): unknown {
  if (
    valor === undefined ||
    valor === null ||
    valor === ''
  ) {
    return undefined;
  }

  if (
    typeof valor ===
    'string'
  ) {
    try {
      return JSON.parse(valor);
    } catch {
      return Symbol(
        'referencia-invalida'
      );
    }
  }

  return valor;
}

/**
 * JSON e multipart chegam com tipos diferentes:
 * - JSON: assuntoId já é number e referenciaExterna já é objeto;
 * - multipart: assuntoId chega string e referenciaExterna via JSON.stringify.
 */
export async function validarNovoTicketComAnexos(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const assuntoIdBruto =
    req.body?.assuntoId;

  const assuntoId =
    typeof assuntoIdBruto ===
      'string'
      ? Number(
          assuntoIdBruto
        )
      : assuntoIdBruto;

  const referenciaExterna =
    normalizarReferenciaExterna(
      req.body
        ?.referenciaExterna
    );

  if (
    typeof referenciaExterna ===
    'symbol'
  ) {
    await limparUploadsTemporarios(
      req
    );

    res.status(400).json({
      erro:
        'Dados inválidos',
      detalhes: [
        {
          campo:
            'referenciaExterna',
          mensagem:
            'referência externa inválida',
        },
      ],
    });

    return;
  }

  const candidato = {
    ...req.body,
    assuntoId,
    referenciaExterna,
  };

  const resultado =
    criarTicketSchema.safeParse(
      candidato
    );

  if (!resultado.success) {
    await limparUploadsTemporarios(
      req
    );

    res.status(400).json({
      erro:
        'Dados inválidos',
      detalhes:
        resultado.error.issues.map(
          (item) => ({
            campo:
              item.path.join('.'),
            mensagem:
              item.message,
          })
        ),
    });

    return;
  }

  req.body =
    resultado.data;

  next();
}
