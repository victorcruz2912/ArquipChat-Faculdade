import type {
  PayloadToken,
} from '../config/jwt.js';

import {
  permissoesDoTicket,
} from './Permissoes.js';

/**
 * Wrapper de compatibilidade.
 *
 * Não contém regra de autorização própria.
 * Toda decisão vem de Permissoes.ts.
 *
 * Se Ctrl+Shift+F por "obterContextoTempoReal" retornar
 * apenas este arquivo, ele pode ser removido futuramente.
 */
export async function obterContextoTempoReal(
  usuario: PayloadToken,
  ticketId: number
) {
  const permissoes =
    await permissoesDoTicket(
      usuario,
      ticketId
    );

  if (!permissoes) {
    return {
      ticket: null,
      papel: null,
    };
  }

  return {
    ticket:
      permissoes.ticket,

    papel:
      permissoes.papelTempoReal,
  };
}
