import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarFiltroNucleo } from '../../../backend/dist/validators/FiltroNucleoValidator.js';

test('AC-006: ausência de filtro é permitida', () => {
  assert.deepEqual(validarFiltroNucleo(undefined), { valido: true, nucleoId: null });
});

test('AC-006: aceita apenas inteiros decimais positivos seguros', () => {
  assert.deepEqual(validarFiltroNucleo('1'), { valido: true, nucleoId: 1 });
  assert.deepEqual(validarFiltroNucleo('103'), { valido: true, nucleoId: 103 });
  assert.deepEqual(validarFiltroNucleo('2147483647'), { valido: true, nucleoId: 2147483647 });
});

test('AC-006: rejeita vazio, inválido, repetido e valores fora da faixa', () => {
  const invalidos = [
    '', ' ', '0', '-1', '01', '1.0', '1.5', '1e2', '+2',
    'NaN', 'Infinity', '2147483648', '9007199254740992',
    ['1', '2'], { id: '1' }, null, true, 3,
  ];
  for (const valor of invalidos) {
    assert.deepEqual(validarFiltroNucleo(valor), { valido: false }, String(valor));
  }
});
