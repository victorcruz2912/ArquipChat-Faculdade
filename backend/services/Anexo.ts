import path from 'node:path';

import {
  fileTypeFromFile,
} from 'file-type';

import {
  TIPOS_ANEXO_ACEITOS,
  type TipoMimeAnexo,
} from '../config/uploads.js';

export interface AnexoTemporarioValidado {
  arquivo:
    Express.Multer.File;

  nomeArquivo:
    string;

  tipoMime:
    TipoMimeAnexo;

  extensao:
    string;

  tamanho:
    number;
}

export class ErroValidacaoAnexo
  extends Error {
  constructor(
    mensagem: string
  ) {
    super(mensagem);
    this.name =
      'ErroValidacaoAnexo';
  }
}

const EXTENSOES_POR_MIME:
Record<TipoMimeAnexo, readonly string[]> = {
  'application/pdf': [
    '.pdf',
  ],

  'image/jpeg': [
    '.jpg',
    '.jpeg',
  ],

  'image/png': [
    '.png',
  ],
};

function ehTipoMimeAceito(
  valor: string
): valor is TipoMimeAnexo {
  return Object.prototype.hasOwnProperty.call(
    TIPOS_ANEXO_ACEITOS,
    valor
  );
}

/**
 * O nome original serve apenas para exibição.
 * Nunca é usado como caminho físico do storage.
 */
export function higienizarNomeArquivo(
  original: string
): string {
  const semBarrasWindows =
    original.replace(
      /\\/g,
      '/'
    );

  const basename =
    path.posix.basename(
      semBarrasWindows
    );

  const normalizado =
    basename
      .normalize('NFC')
      .replace(
        /[\u0000-\u001F\u007F-\u009F]/g,
        ''
      )
      .trim();

  const seguro =
    normalizado ||
    'arquivo';

  return seguro.slice(
    0,
    255
  );
}

export async function validarAnexoTemporario(
  arquivo: Express.Multer.File
): Promise<AnexoTemporarioValidado> {
  const nomeArquivo =
    higienizarNomeArquivo(
      arquivo.originalname
    );

  const extensaoOriginal =
    path.extname(
      nomeArquivo
    ).toLowerCase();

  /*
   * mimetype vem da requisição do cliente.
   * É apenas uma pista — nunca a prova final.
   */
  if (
    !ehTipoMimeAceito(
      arquivo.mimetype
    )
  ) {
    throw new ErroValidacaoAnexo(
      `O tipo declarado do arquivo "${nomeArquivo}" não é permitido.`
    );
  }

  /*
   * file-type lê a assinatura binária (magic bytes) do conteúdo real.
   */
  const detectado =
    await fileTypeFromFile(
      arquivo.path
    );

  if (
    !detectado ||
    !ehTipoMimeAceito(
      detectado.mime
    )
  ) {
    throw new ErroValidacaoAnexo(
      `Não foi possível confirmar um tipo permitido para "${nomeArquivo}".`
    );
  }

  if (
    arquivo.mimetype !==
    detectado.mime
  ) {
    throw new ErroValidacaoAnexo(
      `O conteúdo real de "${nomeArquivo}" não corresponde ao tipo declarado.`
    );
  }

  const extensoesAceitas =
    EXTENSOES_POR_MIME[
      detectado.mime
    ];

  if (
    !extensoesAceitas.includes(
      extensaoOriginal
    )
  ) {
    throw new ErroValidacaoAnexo(
      `A extensão de "${nomeArquivo}" não corresponde ao conteúdo do arquivo.`
    );
  }

  /*
   * A extensão física vem do tipo DETECTADO, não do nome do usuário.
   */
  const extensao =
    TIPOS_ANEXO_ACEITOS[
      detectado.mime
    ];

  return {
    arquivo,
    nomeArquivo,
    tipoMime:
      detectado.mime,
    extensao,
    tamanho:
      arquivo.size,
  };
}

export async function validarAnexosTemporarios(
  arquivos: Express.Multer.File[]
): Promise<AnexoTemporarioValidado[]> {
  const validados:
    AnexoTemporarioValidado[] = [];

  /*
   * São no máximo 3 arquivos. Validar em sequência evita que a
   * limpeza de um arquivo inválido concorra com a leitura dos
   * magic bytes dos demais.
   */
  for (
    const arquivo of
    arquivos
  ) {
    validados.push(
      await validarAnexoTemporario(
        arquivo
      )
    );
  }

  return validados;
}
