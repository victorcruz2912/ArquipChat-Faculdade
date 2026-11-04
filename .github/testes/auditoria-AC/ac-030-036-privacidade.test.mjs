import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirApi, loginAdmin, criarCidadao, limparFixtures, requisitar } from '../build/ambiente.mjs';

let adminToken;
let dono;
before(async () => { await conferirApi(); adminToken = await loginAdmin(); dono = await criarCidadao('Pessoa Teste'); });
after(limparFixtures);

test('AC-036/032 — filtro de nível inválido falha fechado; listagem não expõe senha', async () => {
  for (const filtro of ['nivel=invalido', 'nivel=', 'nivel=usuario&nivel=admin']) {
    const resposta = await requisitar(`/api/usuarios?${filtro}`, { token: adminToken });
    assert.equal(resposta.status, 400, `Filtro ${filtro} deveria gerar 400`);
  }
  const resposta = await requisitar('/api/usuarios?nivel=admin', { token: adminToken });
  assert.equal(resposta.status, 200);
  assert.ok(Array.isArray(resposta.dados));
  assert.ok(resposta.dados.length >= 1);
  for (const usuario of resposta.dados) {
    assert.equal(usuario.nivel, 'admin');
    assert.equal(Object.hasOwn(usuario, 'senha'), false);
    assert.equal(Object.hasOwn(usuario, 'senhaHash'), false);
  }
});

test('AC-030 — cidadão autenticado não pode consultar perfil profissional alheio', async () => {
  const negado = await requisitar('/api/servidores/1', { token: dono.token });
  assert.equal(negado.status, 403);
  const admin = await requisitar('/api/servidores/2147483647', { token: adminToken });
  assert.equal(admin.status, 404, 'Administrador deve alcançar a rota (mas o perfil inexistente é 404).');
});

