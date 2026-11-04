import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { conferirApi, criarCidadao, criarTicket, criarMensagem, verVistoEm, limparFixtures, requisitar } from '../build/ambiente.mjs';

let dono;
before(async () => { await conferirApi(); dono = await criarCidadao('Pessoa Teste'); });
after(limparFixtures);

test('AC-043 — GET é puro; PATCH respeita canal, remetente e cursor', async () => {
  const ticketId = await criarTicket(dono.id);
  const msgSistema1 = await criarMensagem(ticketId, 'sistema', 'assincrono', 'Evento formal 1');
  const msgUsuario = await criarMensagem(ticketId, 'usuario', 'assincrono', 'Mensagem do solicitante');
  const msgSistema2 = await criarMensagem(ticketId, 'sistema', 'assincrono', 'Evento formal 2');
  const msgLive = await criarMensagem(ticketId, 'servidor', 'tempo_real', 'Mensagem ao vivo');

  const historico = await requisitar(`/api/tickets/${ticketId}/mensagens`, { token: dono.token });
  assert.equal(historico.status, 200, JSON.stringify(historico.dados));
  assert.deepEqual(historico.dados.map(item => item.id).sort((a, b) => a - b), [msgSistema1, msgUsuario, msgSistema2].sort((a, b) => a - b));
  assert.equal(await verVistoEm(msgSistema1), null, 'GET não pode escrever vistoEm');
  assert.equal(await verVistoEm(msgSistema2), null, 'GET não pode escrever vistoEm');
  assert.equal(await verVistoEm(msgLive), null);

  const confirmacao = await requisitar(`/api/tickets/${ticketId}/mensagens/vistas`, {
    method: 'PATCH', token: dono.token, body: { ateMensagemId: msgSistema1 },
  });
  assert.equal(confirmacao.status, 200, JSON.stringify(confirmacao.dados));
  assert.equal(confirmacao.dados.atualizadas, 1);
  assert.ok(await verVistoEm(msgSistema1), 'Mensagem formal já carregada deve ficar vista');
  assert.equal(await verVistoEm(msgSistema2), null, 'Mensagem posterior ao cursor deve continuar não vista');
  assert.equal(await verVistoEm(msgUsuario), null, 'Mensagem do próprio autor não deve ser marcada');
  assert.equal(await verVistoEm(msgLive), null, 'Canal tempo_real não deve ser marcado');
});
