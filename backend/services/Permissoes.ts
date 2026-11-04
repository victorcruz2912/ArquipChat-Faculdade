import { prisma } from '../config/prisma.js';

import type {
  StatusTicket,
} from '../generated/client.js';

import type {
  PayloadToken,
} from '../config/jwt.js';

import {
  obterServidorOperacional,
} from './Servidor.js';

import {
  nucleosEmQueExerceChefia,
} from './ChefeDeNucleo.js';

export type PapelTempoReal =
  | 'usuario'
  | 'servidor'
  | null;

export interface TicketParaPermissao {
  id: number;
  usuarioId: number;
  nucleoId: number | null;
  servidorId: number | null;
  status: StatusTicket;
}

export interface PermissoesTicket {
  ticket:
    TicketParaPermissao;

  /*
   * Capacidades.
   *
   * Controllers e Sockets devem perguntar por uma capacidade
   * específica em vez de inferir autorização a partir de "nivel".
   */
  podeVer: boolean;
  podeAssumir: boolean;
  podeResponder: boolean;
  podeGerenciarObservadores: boolean;
  podeParticiparTempoReal: boolean;
  podeMarcarPendente: boolean;
  podeRetomar: boolean;
  podeEncerrar: boolean;
  podeCancelar: boolean;

  /*
   * Contexto calculado.
   * Útil para decisões que ainda precisam saber "por quê".
   */
  ehDono: boolean;
  ehAdmin: boolean;
  ehServidorResponsavel: boolean;
  ehEquipeDoNucleo: boolean;
  ehChefiaAtiva: boolean;
  ehObservador: boolean;

  servidorIdOperacional:
    number | null;

  papelTempoReal:
    PapelTempoReal;
}

const STATUS_RESPOSTA =
  new Set<StatusTicket>([
    'em_atendimento',
    'respondido',
    'pendente',
  ]);

const STATUS_TEMPO_REAL =
  new Set<StatusTicket>([
    'em_atendimento',
    'respondido',
  ]);

const STATUS_ENCERRAVEL =
  new Set<StatusTicket>([
    'em_atendimento',
    'respondido',
    'pendente',
  ]);

const STATUS_PRE_ATENDIMENTO =
  new Set<StatusTicket>([
    'em_analise',
    'aberto',
  ]);

/**
 * Fonte única de autorização de Ticket.
 *
 * Regras consolidadas:
 *
 * VISUALIZAR
 * - admin;
 * - requerente;
 * - servidor responsável;
 * - servidor ATIVO da equipe do núcleo;
 * - chefia ATIVA para ticket em_analise sem núcleo;
 * - observador.
 *
 * ASSUMIR
 * - servidor operacional;
 * - membro da equipe do núcleo;
 * - ticket aberto e ainda sem responsável.
 *
 * RESPONDER (assíncrono)
 * - atendimento já assumido;
 * - estado de atendimento;
 * - requerente, responsável ou admin.
 * - colega da equipe pode VER, mas não responder.
 * - observador nunca responde.
 *
 * TEMPO REAL
 * - atendimento já assumido;
 * - somente em_atendimento/respondido;
 * - requerente OU servidor responsável.
 * - pendente fecha/bloqueia o live enquanto o ticket aguarda terceiro.
 * - admin, colega da equipe e observador podem eventualmente
 *   visualizar o assíncrono, mas não entram automaticamente no live.
 *
 * PENDENTE
 * - somente o servidor responsável coloca;
 * - origem: em_atendimento/respondido.
 *
 * RETOMAR
 * - somente o servidor responsável;
 * - origem: pendente.
 *
 * ENCERRAR
 * - atendimento assumido;
 * - estado em_atendimento/respondido/pendente;
 * - requerente, responsável ou admin.
 *
 * CANCELAR
 * - somente requerente;
 * - antes de existir servidor responsável;
 * - somente em_analise/aberto.
 */
export async function permissoesDoTicket(
  usuario: PayloadToken,
  ticketId: number
): Promise<PermissoesTicket | null> {
  const ticket =
    await prisma.ticket.findUnique({
      where: {
        id:
          ticketId,
      },

      select: {
        id: true,
        usuarioId: true,
        nucleoId: true,
        servidorId: true,
        status: true,
      },
    });

  if (!ticket) {
    return null;
  }

  const ehAdmin =
    usuario.nivel ===
    'admin';

  const ehDono =
    ticket.usuarioId ===
    usuario.sub;

  let servidorIdOperacional:
    number | null =
      null;

  let ehServidorResponsavel =
    false;

  let ehEquipeDoNucleo =
    false;

  let ehChefiaAtiva =
    false;

  /*
   * "nivel=servidor" não é suficiente:
   * capacidade operacional depende de Servidor.ativo.
   *
   * Também toleramos um admin que, no futuro, possua
   * perfil operacional de Servidor.
   */
  if (
    usuario.nivel ===
      'servidor' ||
    usuario.nivel ===
      'admin'
  ) {
    const servidor =
      await obterServidorOperacional(
        usuario.sub
      );

    if (servidor) {
      servidorIdOperacional =
        servidor.id;

      ehServidorResponsavel =
        ticket.servidorId ===
        servidor.id;

      if (ticket.nucleoId) {
        const vinculo =
          await prisma.nucleoServidor.findUnique({
            where: {
              nucleoId_servidorId: {
                nucleoId:
                  ticket.nucleoId,

                servidorId:
                  servidor.id,
              },
            },

            select: {
              nucleoId: true,
            },
          });

        ehEquipeDoNucleo =
          !!vinculo;
      }

      /*
       * Ticket em análise não possui núcleo.
       * A esteira institucional só é visível para admin
       * ou quem exerce alguma chefia ativa (A5).
       */
      if (
        ticket.status ===
          'em_analise' &&
        ticket.nucleoId ===
          null
      ) {
        const chefias =
          await nucleosEmQueExerceChefia(
            servidor.id
          );

        ehChefiaAtiva =
          chefias.length > 0;
      }
    }
  }

  const acessoDireto =
    ehAdmin ||
    ehDono ||
    ehServidorResponsavel ||
    ehEquipeDoNucleo ||
    ehChefiaAtiva;

  let ehObservador =
    false;

  /*
   * Só consultamos observador quando nenhuma capacidade direta
   * já explica o acesso. Isso evita uma query desnecessária
   * para os casos comuns.
   */
  if (!acessoDireto) {
    const observador =
      await prisma.ticketObservador.findFirst({
        where: {
          ticketId:
            ticket.id,

          usuarioId:
            usuario.sub,
          status: 'aceito',
          usuario: { is: { statusConta: 'ativa' } },
        },

        select: {
          id: true,
        },
      });

    ehObservador =
      !!observador;
  }

  const podeVer =
    acessoDireto ||
    ehObservador;

  const atendimentoAssumido =
    ticket.servidorId !==
    null;

  const estadoComResposta =
    STATUS_RESPOSTA.has(
      ticket.status
    );

  const estadoComTempoReal =
    STATUS_TEMPO_REAL.has(
      ticket.status
    );

  const estadoEncerravel =
    STATUS_ENCERRAVEL.has(
      ticket.status
    );

  const participanteAssincrono =
    ehDono ||
    ehServidorResponsavel ||
    ehAdmin;

  const podeAssumir =
    servidorIdOperacional !==
      null &&
    ehEquipeDoNucleo &&
    ticket.nucleoId !==
      null &&
    ticket.status ===
      'aberto' &&
    ticket.servidorId ===
      null;

  const podeGerenciarObservadores =
    ticket.status !== 'encerrado' &&
    ticket.status !== 'cancelado' &&
    (ehDono || ehServidorResponsavel);

  const podeResponder =
    atendimentoAssumido &&
    estadoComResposta &&
    participanteAssincrono;

  const podeParticiparTempoReal =
    atendimentoAssumido &&
    estadoComTempoReal &&
    (
      ehDono ||
      ehServidorResponsavel
    );

  const podeMarcarPendente =
    atendimentoAssumido &&
    ehServidorResponsavel &&
    (
      ticket.status ===
        'em_atendimento' ||
      ticket.status ===
        'respondido'
    );

  const podeRetomar =
    atendimentoAssumido &&
    ehServidorResponsavel &&
    ticket.status ===
      'pendente';

  const podeEncerrar =
    atendimentoAssumido &&
    estadoEncerravel &&
    participanteAssincrono;

  const podeCancelar =
    ehDono &&
    !atendimentoAssumido &&
    STATUS_PRE_ATENDIMENTO.has(
      ticket.status
    );

  const papelTempoReal:
    PapelTempoReal =
      podeParticiparTempoReal
        ? (
            ehDono
              ? 'usuario'
              : 'servidor'
          )
        : null;

  return {
    ticket,

    podeVer,
    podeAssumir,
    podeResponder,
    podeGerenciarObservadores,
    podeParticiparTempoReal,
    podeMarcarPendente,
    podeRetomar,
    podeEncerrar,
    podeCancelar,

    ehDono,
    ehAdmin,
    ehServidorResponsavel,
    ehEquipeDoNucleo,
    ehChefiaAtiva,
    ehObservador,

    servidorIdOperacional,
    papelTempoReal,
  };
}

export function tipoRemetenteDoNivel(
  nivel: string
):
  | 'usuario'
  | 'servidor'
  | 'sistema' {
  return nivel ===
    'usuario'
      ? 'usuario'
      : 'servidor';
}
