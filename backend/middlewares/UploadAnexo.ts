import {
  Request,
  Response,
  NextFunction,
} from 'express';

import multer from 'multer';
import { randomUUID } from 'node:crypto';

import {
  DIRETORIO_ANEXOS_TEMP,
  MAX_ARQUIVOS_POR_MENSAGEM,
  MAX_TAMANHO_ARQUIVO_BYTES,
} from '../config/uploads.js';

import {
  apagarArquivoTemporario,
  garantirEstruturaStorage,
} from '../services/Storage.js';

const storage =
  multer.diskStorage({
    destination:
      (
        _req,
        _arquivo,
        callback
      ) => {
        callback(
          null,
          DIRETORIO_ANEXOS_TEMP
        );
      },

    /*
     * O temporário não usa o nome fornecido pelo cliente.
     * Isso evita colisão e impede que o nome original
     * influencie o caminho físico.
     */
    filename:
      (
        _req,
        _arquivo,
        callback
      ) => {
        callback(
          null,
          randomUUID()
        );
      },
  });

const upload =
  multer({
    storage,

    limits: {
      files:
        MAX_ARQUIVOS_POR_MENSAGEM,

      fileSize:
        MAX_TAMANHO_ARQUIVO_BYTES,

      // Defesa adicional contra formulários multipart gigantes.
      fields: 5,
      fieldSize: 32 * 1024,
      parts:
        MAX_ARQUIVOS_POR_MENSAGEM + 5,
    },
  });

/**
 * Normaliza req.files para o formato usado pela feature.
 */
export function arquivosRecebidos(
  req: Request
): Express.Multer.File[] {
  if (!req.files) {
    return [];
  }

  if (Array.isArray(req.files)) {
    return req.files;
  }

  return Object.values(
    req.files
  ).flat();
}

/**
 * Remove temporários que ainda existirem.
 * rm(..., force:true) torna a limpeza idempotente.
 */
export async function limparUploadsTemporarios(
  req: Request
): Promise<void> {
  const arquivos =
    arquivosRecebidos(req);

  await Promise.allSettled(
    arquivos.map(
      (arquivo) =>
        apagarArquivoTemporario(
          arquivo.path
        )
    )
  );
}

function responderErroMulter(
  erro: multer.MulterError,
  res: Response
): void {
  if (
    erro.code ===
    'LIMIT_FILE_SIZE'
  ) {
    res.status(413).json({
      erro:
        'Cada anexo pode ter no máximo 10 MiB.',
    });

    return;
  }

  if (
    erro.code ===
      'LIMIT_FILE_COUNT' ||
    erro.code ===
      'LIMIT_UNEXPECTED_FILE'
  ) {
    res.status(400).json({
      erro:
        'Envie no máximo 3 anexos no campo "anexos".',
    });

    return;
  }

  if (
    erro.code ===
      'LIMIT_FIELD_VALUE' ||
    erro.code ===
      'LIMIT_FIELD_COUNT' ||
    erro.code ===
      'LIMIT_PART_COUNT'
  ) {
    res.status(400).json({
      erro:
        'O formulário excede os limites permitidos.',
    });

    return;
  }

  res.status(400).json({
    erro:
      'Não foi possível processar os anexos enviados.',
  });
}

/**
 * Recebe multipart/form-data e grava arquivos em quarentena privada.
 *
 * Requisições JSON antigas continuam funcionando: se não for multipart,
 * o middleware simplesmente segue para a próxima etapa.
 */
export async function receberAnexos(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }

  try {
    await garantirEstruturaStorage();
  } catch (erro) {
    console.error(
      'Erro ao preparar storage de anexos:',
      erro
    );

    res.status(500).json({
      erro:
        'O armazenamento de anexos não está disponível.',
    });

    return;
  }

  upload.array(
    'anexos',
    MAX_ARQUIVOS_POR_MENSAGEM
  )(
    req,
    res,
    (erro) => {
      if (!erro) {
        next();
        return;
      }

      /*
       * Multer costuma remover arquivos parciais quando falha,
       * mas repetimos a limpeza de forma idempotente por segurança.
       */
      void limparUploadsTemporarios(
        req
      ).finally(() => {
        if (
          erro instanceof
          multer.MulterError
        ) {
          responderErroMulter(
            erro,
            res
          );

          return;
        }

        console.error(
          'Erro inesperado no upload de anexos:',
          erro
        );

        res.status(400).json({
          erro:
            'Não foi possível processar os anexos enviados.',
        });
      });
    }
  );
}


/**
 * Alias de compatibilidade com o fluxo de respostas já existente.
 */
export const receberAnexosResposta =
  receberAnexos;
