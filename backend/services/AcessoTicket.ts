import type {
  PayloadToken,
} from '../config/jwt.js';

import {
  permissoesDoTicket,
} from './Permissoes.js';

/**
 * COMPATIBILIDADE LEGADA
 * ------------------------------------------------------------
 * O SocketServer antigo usa este helper para operações AO VIVO.
 *
 * Portanto "acessar", neste arquivo, significa:
 * PARTICIPAR DO TEMPO REAL — não apenas visualizar o ticket.
 *
 * Novos códigos devem importar permissoesDoTicket() diretamente.
 */
export async function podeAcessarTicket(
  usuario: PayloadToken,
  ticketId: number
): Promise<boolean> {
  const permissoes =
    await permissoesDoTicket(
      usuario,
      ticketId
    );

  return (
    permissoes
      ?.podeParticiparTempoReal ===
    true
  );
}
