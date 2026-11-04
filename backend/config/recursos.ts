import fs from 'node:fs';
import path from 'node:path';

import { RAIZ_FRONTEND } from './caminhos.js';

export function assetVersionado(caminho: string): string {
  try {
    const mtime = fs.statSync(
      path.join(RAIZ_FRONTEND, caminho)
    ).mtimeMs;

    return `${caminho}?v=${Math.floor(mtime)}`;
  } catch {
    return `${caminho}?erro=arquivo-nao-encontrado`;
  }
}