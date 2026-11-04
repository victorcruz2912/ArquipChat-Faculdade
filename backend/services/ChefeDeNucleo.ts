import { prisma } from '../config/prisma.js';

/**
 * Serviço central de chefia do ArquipChat.
 *
 * REGRA A5
 * ------------------------------------------------------------------
 * - titular ativo exerce chefia do núcleo;
 * - suplente ativo só exerce chefia enquanto existir afastamento
 *   vigente do titular ativo;
 * - indisponibilidade NÃO ativa sucessão;
 * - ausência de titular NÃO promove suplente automaticamente;
 * - núcleo inativo não concede poderes de chefia;
 * - servidor inativo não exerce chefia.
 *
 * Toda regra sobre "quem é chefe agora?" deve passar por este arquivo.
 */

/**
 * Retorna os IDs dos núcleos em que o servidor exerce chefia
 * no instante informado.
 */
export async function nucleosEmQueExerceChefia(
  servidorId: number,
  agora = new Date()
): Promise<number[]> {
  const servidor =
    await prisma.servidor.findUnique({
      where: {
        id: servidorId,
      },
      select: {
        id: true,
        ativo: true,
      },
    });

  if (!servidor?.ativo) {
    return [];
  }

  /*
   * Buscamos apenas vínculos potencialmente capazes de exercer chefia
   * e somente em núcleos ativos.
   */
  const vinculos =
    await prisma.nucleoServidor.findMany({
      where: {
        servidorId,

        papel: {
          in: [
            'titular',
            'suplente',
          ],
        },

        nucleo: {
          ativo: true,
        },
      },

      select: {
        nucleoId: true,
        papel: true,
      },
    });

  if (vinculos.length === 0) {
    return [];
  }

  /*
   * Titular ativo exerce chefia imediatamente.
   */
  const nucleosTitular =
    vinculos
      .filter(
        (vinculo) =>
          vinculo.papel ===
          'titular'
      )
      .map(
        (vinculo) =>
          vinculo.nucleoId
      );

  /*
   * Suplentes precisam da segunda metade da A5:
   * titular ativo + afastamento vigente daquele titular.
   */
  const nucleosSuplente =
    vinculos
      .filter(
        (vinculo) =>
          vinculo.papel ===
          'suplente'
      )
      .map(
        (vinculo) =>
          vinculo.nucleoId
      );

  if (
    nucleosSuplente.length === 0
  ) {
    return [
      ...new Set(
        nucleosTitular
      ),
    ];
  }

  /*
   * Procuramos, em lote, os núcleos de suplência cujo titular:
   *
   * 1. existe;
   * 2. está ativo;
   * 3. possui afastamento vigente.
   *
   * Sem titular não há promoção automática do suplente.
   */
  const titularesAfastados =
    await prisma.nucleoServidor.findMany({
      where: {
        nucleoId: {
          in:
            nucleosSuplente,
        },

        papel:
          'titular',

        servidor: {
          ativo: true,

          afastamentos: {
            some: {
              inicio: {
                lte: agora,
              },

              fim: {
                gte: agora,
              },
            },
          },
        },
      },

      select: {
        nucleoId: true,
      },
    });

  const nucleosComSuplenciaAtiva =
    titularesAfastados.map(
      (vinculo) =>
        vinculo.nucleoId
    );

  return [
    ...new Set([
      ...nucleosTitular,
      ...nucleosComSuplenciaAtiva,
    ]),
  ];
}


/**
 * Diz se um servidor exerce chefia de um núcleo específico agora.
 */
export async function exerceChefiaNoNucleo(
  servidorId: number,
  nucleoId: number,
  agora = new Date()
): Promise<boolean> {
  const nucleos =
    await nucleosEmQueExerceChefia(
      servidorId,
      agora
    );

  return nucleos.includes(
    nucleoId
  );
}


/**
 * Resolve o usuário autenticado até seu perfil operacional
 * de Servidor e devolve as chefias exercidas agora.
 *
 * Útil para:
 * - middlewares;
 * - GET /nucleos/permissoes;
 * - qualquer controller que precise descobrir capacidades.
 */
export async function chefiaAtivaDoUsuario(
  usuarioId: number,
  agora = new Date()
): Promise<{
  servidorId: number | null;
  nucleoIds: number[];
}> {
  const servidor =
    await prisma.servidor.findUnique({
      where: {
        usuarioId,
      },

      select: {
        id: true,
        ativo: true,
      },
    });

  if (!servidor?.ativo) {
    return {
      servidorId: null,
      nucleoIds: [],
    };
  }

  const nucleoIds =
    await nucleosEmQueExerceChefia(
      servidor.id,
      agora
    );

  return {
    servidorId:
      servidor.id,

    nucleoIds,
  };
}


/**
 * Atalho para saber se um usuário possui ao menos
 * uma chefia ativa.
 */
export async function usuarioExerceAlgumaChefia(
  usuarioId: number,
  agora = new Date()
): Promise<boolean> {
  const {
    nucleoIds,
  } =
    await chefiaAtivaDoUsuario(
      usuarioId,
      agora
    );

  return (
    nucleoIds.length > 0
  );
}
