import {
  Request,
  Response,
} from 'express';

import {
  stat,
} from 'node:fs/promises';

import {
  prisma,
} from '../config/prisma.js';

import {
  permissoesDoTicket,
} from '../services/Permissoes.js';

import { janelasHistoricoTempoReal, pertenceAoHistoricoPermitido } from '../services/PermissoesTempoReal.js';

import {
  resolverCaminhoAnexo,
} from '../services/Storage.js';

function nomeSeguroParaDownload(
  nomeArquivo: string
): string {
  const seguro =
    nomeArquivo
      .replace(
        /[\r\n\u0000-\u001F\u007F]/g,
        ''
      )
      .trim();

  return seguro ||
    'arquivo';
}

function codigoErroFilesystem(
  erro: unknown
): string | undefined {
  if (
    typeof erro === 'object' &&
    erro !== null &&
    'code' in erro
  ) {
    return String(
      (
        erro as {
          code?: unknown;
        }
      ).code
    );
  }

  return undefined;
}

/**
 * GET /api/anexos/:id
 *
 * Origem possível:
 * - Anexo.ticketId       -> documento original da solicitação;
 * - Anexo.mensagemId     -> anexo de mensagem assíncrona ou live.
 *
 * Mensagem tempo_real recebe política mais restrita que simples podeVer.
 */
export async function baixarAnexo(
  req: Request,
  res: Response
) {
  const anexoId =
    Number(
      req.params.id
    );

  if (
    !Number.isInteger(anexoId) ||
    anexoId <= 0
  ) {
    res.status(400).json({
      erro:
        'id de anexo inválido',
    });

    return;
  }

  const anexo =
    await prisma.anexo.findUnique({
      where: {
        id:
          anexoId,
      },

      select: {
        id: true,
        ticketId: true,
        nomeArquivo: true,
        caminho: true,
        tipoMime: true,
        tamanho: true,

        mensagem: {
          select: {
            ticketId: true,
            canal: true,
            criadoEm: true,
          },
        },
      },
    });

  if (!anexo) {
    res.status(404).json({
      erro:
        'Anexo não encontrado',
    });

    return;
  }

  const origemTicket =
    anexo.ticketId !== null;

  const origemMensagem =
    anexo.mensagem !== null;

  /*
   * O CHECK XOR do banco deveria impedir isto.
   * Mantemos a defesa caso exista dado legado/inconsistente.
   */
  if (
    origemTicket ===
    origemMensagem
  ) {
    console.error(
      `Origem inconsistente no anexo ${anexo.id}.`
    );

    res.status(500).json({
      erro:
        'O anexo está indisponível.',
    });

    return;
  }

  const ticketId =
    anexo.ticketId ??
    anexo.mensagem!.ticketId;

  if (
    anexo.mensagem?.canal ===
    'tempo_real'
  ) {
    const janelas = await janelasHistoricoTempoReal(
      req.usuario!,
      ticketId
    );
    const podeLer = pertenceAoHistoricoPermitido(
      anexo.mensagem.criadoEm,
      janelas
    );

    if (!podeLer) {
      res.status(403).json({
        erro: 'Você não tem acesso a este anexo do tempo real.',
      });
      return;
    }

  } else {
    const permissoes =
      await permissoesDoTicket(
        req.usuario!,
        ticketId
      );

    if (!permissoes) {
      res.status(404).json({
        erro:
          'Anexo não encontrado',
      });

      return;
    }

    if (!permissoes.podeVer) {
      res.status(403).json({
        erro:
          'Você não tem acesso a este anexo',
      });

      return;
    }
  }

  let caminhoAbsoluto: string;

  try {
    caminhoAbsoluto =
      resolverCaminhoAnexo(
        anexo.caminho
      );
  } catch (erro) {
    console.error(
      `Chave de storage inválida no anexo ${anexo.id}:`,
      erro
    );

    res.status(500).json({
      erro:
        'O anexo está indisponível.',
    });

    return;
  }

  try {
    const informacoes =
      await stat(
        caminhoAbsoluto
      );

    if (!informacoes.isFile()) {
      console.error(
        `Storage do anexo ${anexo.id} não aponta para um arquivo regular.`
      );

      res.status(404).json({
        erro:
          'Anexo não encontrado',
      });

      return;
    }

    if (
      informacoes.size !==
      anexo.tamanho
    ) {
      console.error(
        `Tamanho divergente no anexo ${anexo.id}: banco=${anexo.tamanho}, disco=${informacoes.size}.`
      );

      res.status(500).json({
        erro:
          'O anexo está temporariamente indisponível.',
      });

      return;
    }

  } catch (erro) {
    const codigo =
      codigoErroFilesystem(
        erro
      );

    if (
      codigo === 'ENOENT' ||
      codigo === 'ENOTDIR'
    ) {
      console.error(
        `Arquivo físico ausente para o anexo ${anexo.id}.`
      );

      res.status(404).json({
        erro:
          'Anexo não encontrado',
      });

      return;
    }

    console.error(
      `Erro ao consultar o arquivo físico do anexo ${anexo.id}:`,
      erro
    );

    res.status(500).json({
      erro:
        'O anexo está indisponível.',
    });

    return;
  }

  const nomeArquivo =
    nomeSeguroParaDownload(
      anexo.nomeArquivo
    );

  res.download(
    caminhoAbsoluto,
    nomeArquivo,
    {
      headers: {
        'Content-Type':
          anexo.tipoMime,
        'X-Content-Type-Options':
          'nosniff',
        'Cache-Control':
          'private, no-store',
      },
    },
    (erro) => {
      if (!erro) {
        return;
      }

      console.error(
        `Erro durante o streaming do anexo ${anexo.id}:`,
        erro
      );

      if (!res.headersSent) {
        const codigo =
          codigoErroFilesystem(
            erro
          );

        if (
          codigo === 'ENOENT' ||
          codigo === 'ENOTDIR'
        ) {
          res.status(404).json({
            erro:
              'Anexo não encontrado',
          });

          return;
        }

        res.status(500).json({
          erro:
            'Não foi possível baixar o anexo.',
        });

        return;
      }

      /*
       * Se o streaming já começou, não tentamos responder um segundo JSON.
       * Encerramos o socket HTTP para não deixar resposta parcial pendurada.
       */
      res.destroy(erro);
    }
  );
}
