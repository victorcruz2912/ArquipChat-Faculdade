/**
 * AC-006 — valida o filtro opcional usado em /tickets/painel e /tickets/fila.
 *
 * Ausência é diferente de filtro inválido. A validação NÃO substitui a
 * autorização por núcleo aplicada pelo controller.
 */
export type FiltroNucleo =
  | { valido: true; nucleoId: number | null }
  | { valido: false };

export function validarFiltroNucleo(valor: unknown): FiltroNucleo {
  if (valor === undefined) {
    return { valido: true, nucleoId: null };
  }

  // Rejeita vazio, espaços, arrays (parâmetros repetidos), objetos, etc.
  // Exige representação decimal positiva, sem zeros à esquerda.
  if (typeof valor !== 'string' || !/^[1-9][0-9]*$/.test(valor)) {
    return { valido: false };
  }

  const nucleoId = Number(valor);
  if (!Number.isSafeInteger(nucleoId) || nucleoId > 2_147_483_647) {
    return { valido: false };
  }

  return { valido: true, nucleoId };
}
