import {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  responderSchema,
} from '../validators/TicketValidator.js';

import {
  arquivosRecebidos,
  limparUploadsTemporarios,
} from '../middlewares/UploadAnexo.js';

/**
 * Valida a resposta depois do Multer, pois em multipart/form-data
 * é o Multer quem popula req.body.
 *
 * Invariante da mensagem:
 * - texto pode ser vazio;
 * - anexos podem estar ausentes;
 * - os dois NÃO podem estar vazios ao mesmo tempo.
 */
export async function validarRespostaComAnexos(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const resultado =
    responderSchema.safeParse(
      req.body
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

  const arquivos =
    arquivosRecebidos(req);

  const temTexto =
    req.body.conteudo
      .trim()
      .length > 0;

  if (
    !temTexto &&
    arquivos.length === 0
  ) {
    await limparUploadsTemporarios(
      req
    );

    res.status(400).json({
      erro:
        'A resposta precisa conter texto ou pelo menos um anexo.',
    });

    return;
  }

  next();
}
