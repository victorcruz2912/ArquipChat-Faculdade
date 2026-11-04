import dotenv from 'dotenv';

import { CAMINHO_ENV } from './caminhos.js';

dotenv.config({ path: CAMINHO_ENV });

function normalizarBasePath(valor?: string): string {
  const caminho = (valor ?? '').trim();

  if (!caminho || caminho === '/') {
    return '';
  }

  return `/${caminho.replace(/^\/+|\/+$/g, '')}`;
}

export const PORT = Number(process.env.PORT) || 3000;
export const HOST = process.env.HOST || '0.0.0.0';
export const BASE_PATH = normalizarBasePath(process.env.BASE_PATH);

// Diretório físico de anexos.
// Vazio = usa o fallback privado do projeto definido em config/uploads.ts.
// Pode ser absoluto (recomendado na VM) ou relativo à raiz do monorepo.
export const UPLOAD_DIR = (process.env.UPLOAD_DIR ?? '').trim();

export function comBasePath(caminho: string): string {
  if (!caminho) {
    return BASE_PATH || '/';
  }

  if (
    caminho.startsWith('http://') ||
    caminho.startsWith('https://') ||
    caminho.startsWith('//') ||
    caminho.startsWith('#') ||
    caminho.startsWith('mailto:') ||
    caminho.startsWith('tel:')
  ) {
    return caminho;
  }

  const caminhoNormalizado = caminho.startsWith('/')
    ? caminho
    : `/${caminho}`;

  if (
    BASE_PATH &&
    (
      caminhoNormalizado === BASE_PATH ||
      caminhoNormalizado.startsWith(`${BASE_PATH}/`)
    )
  ) {
    return caminhoNormalizado;
  }

  return `${BASE_PATH}${caminhoNormalizado}`;
}

export const SOCKET_PATH = comBasePath('/socket.io');
