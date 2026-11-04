import { prisma } from '../config/prisma.js';
import type { PayloadToken } from '../config/jwt.js';
import { obterServidorOperacional } from './Servidor.js';
import { permissoesDoTicket } from './Permissoes.js';

export type JanelaTempoReal = {
  inicio: Date;
  fim: Date | null;
};

/**
 * Histórico é uma capacidade distinta da participação ativa:
 * - exige participação real numa sessão aceita;
 * - observador, admin e equipe de núcleo não recebem acesso automático;
 * - servidor precisa continuar ativo para consultar;
 * - só dá acesso às mensagens escritas DURANTE a(s) sessão(ões)
 *   nas quais a pessoa participou.
 *
 * Enquanto Mensagem não tiver FK para SessaoTempoReal, o vínculo é inferido
 * por criadoEm entre aceitaEm/encerradaEm. Guardamos esta limitação na
 * documentação para futura migration sem ampliar acesso agora.
 */
export async function janelasHistoricoTempoReal(
  usuario: PayloadToken,
  ticketId: number
): Promise<JanelaTempoReal[]> {
  const permissoes = await permissoesDoTicket(usuario, ticketId);
  if (!permissoes) return [];

  if (usuario.nivel === 'usuario') {
    if (!permissoes.ehDono) return [];
  } else if (usuario.nivel === 'servidor') {
    const servidor = await obterServidorOperacional(usuario.sub);
    if (!servidor) return [];
  } else {
    return []; // admin e observador não herdam leitura de chat privado
  }

  const sessoes = await prisma.sessaoTempoReal.findMany({
    where: {
      ticketId,
      status: { in: ['ativa', 'encerrada'] },
      aceitaPorId: { not: null },
      aceitaEm: { not: null },
      OR: [
        { solicitadoPorId: usuario.sub },
        { aceitaPorId: usuario.sub },
      ],
    },
    select: {
      aceitaEm: true,
      encerradaEm: true,
      status: true,
    },
  });

  return sessoes.flatMap((sessao): JanelaTempoReal[] => {
    if (!sessao.aceitaEm) return [];
    if (sessao.status === 'encerrada' && !sessao.encerradaEm) {
      // Registro inconsistente: não criamos uma janela de leitura infinita.
      return [];
    }
    return [{
      inicio: sessao.aceitaEm,
      fim: sessao.encerradaEm,
    }];
  });
}

export function pertenceAoHistoricoPermitido(
  criadoEm: Date,
  janelas: readonly JanelaTempoReal[]
): boolean {
  return janelas.some(({ inicio, fim }) =>
    criadoEm >= inicio && (fim === null || criadoEm <= fim)
  );
}
