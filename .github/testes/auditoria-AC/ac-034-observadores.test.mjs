import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirApi, loginAdmin, criarCidadao, criarTicket, limparFixtures, requisitar, pool } from '../build/ambiente.mjs';

let adminToken;
let dono;
let convidado;
before(async () => { await conferirApi(); adminToken = await loginAdmin(); dono = await criarCidadao('Pessoa Teste'); convidado = await criarCidadao('Pessoa Convite'); });
after(limparFixtures);

test('AC-034/037 — convite pendente não concede leitura; aceite concede apenas leitura', async () => {
  const ticketId = await criarTicket(dono.id);
  const baseTicket = `/api/tickets/${ticketId}`;

  const semConvite = await requisitar(`${baseTicket}/mensagens`, { token: convidado.token });
  assert.equal(semConvite.status, 403);

  const convite = await requisitar(`${baseTicket}/observadores`, {
    method: 'POST', token: dono.token, body: { usuarioId: convidado.id },
  });
  assert.equal(convite.status, 201, JSON.stringify(convite.dados));
  assert.equal(convite.dados.status, 'pendente');

  const { rows: antes } = await pool.query(
    'SELECT status FROM ticket_observadores WHERE "ticketId" = $1 AND "usuarioId" = $2',
    [ticketId, convidado.id],
  );
  assert.equal(antes[0].status, 'pendente');
  assert.equal((await requisitar(`${baseTicket}/mensagens`, { token: convidado.token })).status, 403);

  const aceito = await requisitar(`${baseTicket}/observadores/convite`, {
    method: 'PATCH', token: convidado.token, body: { resposta: 'aceitar' },
  });
  assert.equal(aceito.status, 200, JSON.stringify(aceito.dados));
  assert.equal(aceito.dados.status, 'aceito');

  const leitura = await requisitar(`${baseTicket}/mensagens`, { token: convidado.token });
  assert.equal(leitura.status, 200, JSON.stringify(leitura.dados));

  const vistas = await requisitar(`${baseTicket}/mensagens/vistas`, {
    method: 'PATCH', token: convidado.token, body: { ateMensagemId: 1 },
  });
  assert.equal(vistas.status, 403, 'Observador não pode confirmar leitura em nome do titular.');

  const observadores = await requisitar(`${baseTicket}/observadores`, { token: convidado.token });
  assert.equal(observadores.status, 200);
  assert.ok(Array.isArray(observadores.dados));
  for (const registro of observadores.dados) {
    assert.equal(Object.hasOwn(registro.usuario, 'email'), false);
    assert.equal(Object.hasOwn(registro.usuario, 'afiliacao'), false);
  }

  // Administrador que não é titular nem atendente não ganha delegação automática.
  const delegacao = await requisitar(`${baseTicket}/observadores`, {
    method: 'POST', token: adminToken, body: { usuarioId: convidado.id },
  });
  assert.equal(delegacao.status, 403);
});

