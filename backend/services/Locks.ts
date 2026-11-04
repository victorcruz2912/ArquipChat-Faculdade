const LOCK_NUCLEO_ESTRUTURA = 2001;
const LOCK_SERVIDOR_ESTRUTURA = 2002;

/**
 * Serializa mutações estruturais do mesmo núcleo.
 *
 * O cast para text é necessário porque pg_advisory_xact_lock()
 * retorna void, tipo que o Prisma 7 não consegue desserializar
 * em $queryRaw.
 */
export async function travarEstruturaNucleo(
  tx: any,
  nucleoId: number
) {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(
      ${LOCK_NUCLEO_ESTRUTURA}::int,
      ${nucleoId}::int
    )::text AS lock
  `;
}

/**
 * Serializa mudanças que dependem do estado estrutural
 * de um servidor (ex.: vínculo/papel x desativação).
 */
export async function travarEstruturaServidor(
  tx: any,
  servidorId: number
) {
  await tx.$queryRaw`
    SELECT pg_advisory_xact_lock(
      ${LOCK_SERVIDOR_ESTRUTURA}::int,
      ${servidorId}::int
    )::text AS lock
  `;
}

/**
 * Quando uma operação envolve mais de um servidor,
 * trava sempre em ordem crescente para reduzir risco
 * de deadlock entre transações concorrentes.
 */
export async function travarEstruturaServidores(
  tx: any,
  servidorIds: number[]
) {
  const ids = [...new Set(servidorIds)]
    .sort((a, b) => a - b);

  for (const servidorId of ids) {
    await travarEstruturaServidor(
      tx,
      servidorId
    );
  }
}
