export const TRANSICOES_TICKET = {
    em_analise: [
      'aberto',
      'cancelado',
    ],
  
    aberto: [
      'em_atendimento',
      'cancelado',
    ],
  
    em_atendimento: [
      'respondido',
      'pendente',
      'encerrado',
    ],
  
    respondido: [
      'em_atendimento',
      'pendente',
      'encerrado',
    ],
  
    pendente: [
      'em_atendimento',
      'encerrado',
    ],
  
    encerrado: [],
  
    cancelado: [],
  } as const;
  
  export type StatusTicketAplicacao =
    keyof typeof TRANSICOES_TICKET;
  
  export function podeTransicionarTicket(
    atual: StatusTicketAplicacao,
    proximo: StatusTicketAplicacao
  ): boolean {
    return (
      TRANSICOES_TICKET[atual] as readonly StatusTicketAplicacao[]
    ).includes(proximo);
  } 