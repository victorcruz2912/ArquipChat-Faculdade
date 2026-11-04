import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function encontrarRaizProjeto(inicio: string): string {
  let atual = inicio;

  while (true) {
    const encontrouRaiz =
      fs.existsSync(path.join(atual, 'package.json')) &&
      fs.existsSync(path.join(atual, 'backend')) &&
      fs.existsSync(path.join(atual, 'frontend'));

    if (encontrouRaiz) {
      return atual;
    }

    const pai = path.dirname(atual);

    if (pai === atual) {
      throw new Error(
        'Não foi possível localizar a raiz do projeto ArquipChat.'
      );
    }

    atual = pai;
  }
}

export const RAIZ_PROJETO = encontrarRaizProjeto(__dirname);

export const RAIZ_FRONTEND = path.join(
  RAIZ_PROJETO,
  'frontend'
);

export const CAMINHO_ENV = path.join(
  RAIZ_PROJETO,
  ".env"
);