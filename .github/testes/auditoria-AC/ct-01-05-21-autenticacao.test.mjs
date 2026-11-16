import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { createRequire } from 'node:module';
import {
  conferirApi,
  loginAdmin,
  criarCidadao,
  limparFixtures,
  requisitar,
} from '../build/ambiente.mjs';

// Resolve a dependencia a partir do workspace backend (monorepo npm).
const requireBackend = createRequire(
  new URL('../../../backend/package.json', import.meta.url)
);
const jwt = requireBackend('jsonwebtoken');

before(conferirApi);
after(limparFixtures);

test('CT-01: login valido retorna token JWT', async () => {
  const token = await loginAdmin();
  assert.equal(typeof token, 'string');
  assert.ok(token.length > 20);
});

test('CT-02: login com senha invalida e rejeitado', async () => {
  const resposta = await requisitar('/api/auth/login', {
    method: 'POST',
    body: {
      email: process.env.ADMIN_EMAIL,
      senha: 'senha-incorreta-para-teste-de-qa',
    },
  });
  assert.equal(resposta.status, 401);
  assert.equal(Object.hasOwn(resposta.dados ?? {}, 'token'), false);
});

test('CT-03: rota de tickets sem Bearer retorna HTTP 401', async () => {
  const resposta = await requisitar('/api/tickets/meus');
  assert.equal(resposta.status, 401);
});

test('CT-04: usuario comum nao acessa fila de atendimento', async () => {
  const usuario = await criarCidadao('Pessoa Teste');
  const resposta = await requisitar('/api/tickets/fila', {
    token: usuario.token,
  });
  assert.equal(resposta.status, 403);
});

test('CT-05: token valido permite consultar a propria identidade', async () => {
  const token = await loginAdmin();
  const resposta = await requisitar('/api/auth/eu', { token });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.dados?.usuario?.nivel, 'admin');
  assert.ok(Number.isInteger(resposta.dados?.usuario?.sub));
});

test('CT-21: token JWT expirado e rejeitado', async () => {
  const tokenExpirado = jwt.sign(
    {
      sub: 999999,
      nivel: 'usuario',
      exp: Math.floor(Date.now() / 1000) - 60,
    },
    process.env.JWT_SECRET
  );
  const resposta = await requisitar('/api/tickets/meus', {
    token: tokenExpirado,
  });
  assert.equal(resposta.status, 401);
});
