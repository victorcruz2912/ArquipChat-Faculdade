import {
  mkdir,
  rename,
  rm,
  stat,
} from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

import {
  DIRETORIO_ANEXOS_TEMP,
  RAIZ_ANEXOS,
} from '../config/uploads.js';

export interface DestinoAnexo {
  chave: string;
  caminhoAbsoluto: string;
}

function validarId(
  valor: number,
  nome: string
): void {
  if (
    !Number.isInteger(valor) ||
    valor <= 0
  ) {
    throw new Error(
      `${nome} inválido para armazenamento de anexo.`
    );
  }
}

function validarExtensao(
  extensao: string
): string {
  const normalizada =
    extensao.toLowerCase();

  if (
    !/^\.[a-z0-9]+$/.test(
      normalizada
    )
  ) {
    throw new Error(
      'Extensão de anexo inválida.'
    );
  }

  return normalizada;
}

/**
 * Converte uma chave relativa persistida no banco em um caminho físico
 * e impede path traversal para fora de RAIZ_ANEXOS.
 */
export function resolverCaminhoAnexo(
  chave: string
): string {
  if (!chave?.trim()) {
    throw new Error(
      'Chave de anexo vazia.'
    );
  }

  const caminhoAbsoluto =
    path.resolve(
      RAIZ_ANEXOS,
      chave
    );

  const relativo =
    path.relative(
      RAIZ_ANEXOS,
      caminhoAbsoluto
    );

  if (
    relativo.startsWith('..') ||
    path.isAbsolute(relativo)
  ) {
    throw new Error(
      'Caminho de anexo fora do storage permitido.'
    );
  }

  return caminhoAbsoluto;
}

/**
 * Cria os diretórios privados usados pelo storage.
 * Nenhum deles deve ser servido por express.static().
 */
export async function garantirEstruturaStorage():
Promise<void> {
  await mkdir(
    DIRETORIO_ANEXOS_TEMP,
    { recursive: true }
  );
}

/**
 * Gera o destino definitivo sem usar o nome enviado pelo usuário.
 *
 * A chave é relativa e portátil para persistência no banco:
 * tickets/42/mensagens/781/<uuid>.pdf
 */
/**
 * Destino para documento enviado junto da solicitação original.
 *
 * tickets/42/solicitacao/<uuid>.pdf
 */
export function criarDestinoAnexoSolicitacao(
  ticketId: number,
  extensao: string
): DestinoAnexo {
  validarId(ticketId, 'ticketId');

  const ext =
    validarExtensao(extensao);

  const nomeInterno =
    `${randomUUID()}${ext}`;

  const chave =
    path.posix.join(
      'tickets',
      String(ticketId),
      'solicitacao',
      nomeInterno
    );

  return {
    chave,
    caminhoAbsoluto:
      resolverCaminhoAnexo(chave),
  };
}

export function criarDestinoAnexo(
  ticketId: number,
  mensagemId: number,
  extensao: string
): DestinoAnexo {
  validarId(ticketId, 'ticketId');
  validarId(
    mensagemId,
    'mensagemId'
  );

  const ext =
    validarExtensao(extensao);

  const nomeInterno =
    `${randomUUID()}${ext}`;

  const chave =
    path.posix.join(
      'tickets',
      String(ticketId),
      'mensagens',
      String(mensagemId),
      nomeInterno
    );

  return {
    chave,
    caminhoAbsoluto:
      resolverCaminhoAnexo(chave),
  };
}

/**
 * Move um arquivo já validado da quarentena temporária para o destino final.
 */
export async function moverArquivoParaDestino(
  caminhoTemporario: string,
  destino: DestinoAnexo
): Promise<void> {
  await mkdir(
    path.dirname(
      destino.caminhoAbsoluto
    ),
    { recursive: true }
  );

  await rename(
    caminhoTemporario,
    destino.caminhoAbsoluto
  );
}

/**
 * Remove um arquivo persistido. É idempotente: não falha se ele já não existir.
 */
export async function apagarAnexoPorChave(
  chave: string
): Promise<void> {
  const caminho =
    resolverCaminhoAnexo(chave);

  await rm(
    caminho,
    { force: true }
  );
}

/**
 * Remove um temporário conhecido. Usado na compensação de falhas de upload.
 */
export async function apagarArquivoTemporario(
  caminhoTemporario: string
): Promise<void> {
  const absoluto =
    path.resolve(
      caminhoTemporario
    );

  const relativo =
    path.relative(
      DIRETORIO_ANEXOS_TEMP,
      absoluto
    );

  if (
    relativo.startsWith('..') ||
    path.isAbsolute(relativo)
  ) {
    throw new Error(
      'Arquivo temporário fora da quarentena permitida.'
    );
  }

  await rm(
    absoluto,
    { force: true }
  );
}

export async function anexoExiste(
  chave: string
): Promise<boolean> {
  try {
    await stat(
      resolverCaminhoAnexo(
        chave
      )
    );

    return true;
  } catch {
    return false;
  }
}
