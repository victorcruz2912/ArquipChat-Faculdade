import path from 'node:path';

import { RAIZ_PROJETO } from './caminhos.js';
import { UPLOAD_DIR } from './ambiente.js';

export const MAX_ARQUIVOS_POR_MENSAGEM = 3;
export const MAX_TAMANHO_ARQUIVO_BYTES = 10 * 1024 * 1024; // 10 MiB

// Lista fechada: tudo que não estiver aqui é recusado.
// A validação real do conteúdo (magic bytes) entra no commit 2.
export const TIPOS_ANEXO_ACEITOS = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
} as const;

export type TipoMimeAnexo =
  keyof typeof TIPOS_ANEXO_ACEITOS;

function resolverRaizUploads(): string {
  if (!UPLOAD_DIR) {
    return path.join(
      RAIZ_PROJETO,
      'database',
      'storage',
      'anexos'
    );
  }

  return path.isAbsolute(UPLOAD_DIR)
    ? path.normalize(UPLOAD_DIR)
    : path.resolve(
        RAIZ_PROJETO,
        UPLOAD_DIR
      );
}

export const RAIZ_ANEXOS =
  resolverRaizUploads();

export const DIRETORIO_ANEXOS_TEMP =
  path.join(
    RAIZ_ANEXOS,
    'tmp'
  );
