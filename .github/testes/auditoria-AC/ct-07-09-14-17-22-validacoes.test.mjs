import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  conferirApi, criarCidadao, criarTicket, criarMensagem,
  limparFixtures, loginAdmin, pool, requisitar,
} from '../build/ambiente.mjs';

/**
 * CT-07, CT-09, CT-14, CT-17 e CT-22.
 * Os testes dependem do bloqueio de segurança do helper ambiente.mjs:
 * só CI=true / NODE_ENV=test / banco local arquip_ci.
 * Nenhuma credencial institucional é usada.
 */
let titular;
let terceiro;
let adminToken;
let nucleoId;
const notificacoesCriadas = [];

before(async () => {
  await conferirApi();
  titular = await criarCidadao('Pessoa Qa Validacao');
  terceiro = await criarCidadao('Pessoa Qa Consulta');
  adminToken = await loginAdmin();
  const { rows } = await pool.query(
    'SELECT id FROM nucleos WHERE sigla = $1 AND ativo = TRUE LIMIT 1',
    ['NUSIST'],
  );
  assert.equal(rows.length, 1, 'Nucleo NUSIST ausente na seed de CI');
  nucleoId = rows[0].id;
});

after(async () => {
  try {
    if (notificacoesCriadas.length) {
      await pool.query('DELETE FROM notificacoes WHERE id = ANY($1::int[])', [notificacoesCriadas]);
    }
  } finally {
    await limparFixtures();
  }
});

test('CT-07: dados obrigatorios invalidos sao rejeitados sem gravar tickets', async () => {
  const { rows: antes } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [titular.id],
  );
  const casos = [
    { titulo: '', assuntoId: 1, descricao: 'Teste' },
    { titulo: 'Ticket de teste', descricao: 'Teste' },
    { titulo: 'Ticket de teste', assuntoId: 1, descricao: '' },
  ];
  for (const body of casos) {
    const resp = await requisitar('/api/tickets', { method: 'POST', token: titular.token, body });
    assert.equal(resp.status, 400, `Entrada invalida aceita: ${JSON.stringify(resp.dados)}`);
    assert.equal(resp.dados?.erro, 'Dados inválidos');
  }
  const { rows: depois } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [titular.id],
  );
  assert.equal(depois[0].total, antes[0].total, 'Nao pode persistir ticket invalido');
});

test('CT-09: fila lista tickets abertos e nao atribuidos do nucleo', async () => {
  const ticketId = await criarTicket(titular.id);
  await pool.query(
    'UPDATE tickets SET status = $1, "nucleoId" = $2, "servidorId" = NULL WHERE id = $3',
    ['aberto', nucleoId, ticketId],
  );
  const resposta = await requisitar(`/api/tickets/fila?nucleoId=${nucleoId}`, { token: adminToken });
  assert.equal(resposta.status, 200, JSON.stringify(resposta.dados));
  assert.ok(Array.isArray(resposta.dados));
  assert.ok(resposta.dados.some((t) => t.id === ticketId), 'Ticket elegivel nao aparece na fila');
  assert.ok(resposta.dados.every((t) => t.status === 'aberto' && t.servidorId === null));
  assert.ok(resposta.dados.every((t) => t.nucleoId === nucleoId));
});

test('CT-14: historico retorna mensagens assincronas ao titular e bloqueia terceiros', async () => {
  const ticketId = await criarTicket(titular.id);
  const texto = `Mensagem sintetica ${randomUUID()}`;
  const mensagemId = await criarMensagem(ticketId, 'sistema', 'assincrono', texto);
  const resposta = await requisitar(`/api/tickets/${ticketId}/mensagens`, { token: titular.token });
  assert.equal(resposta.status, 200, JSON.stringify(resposta.dados));
  assert.ok(Array.isArray(resposta.dados));
  assert.ok(resposta.dados.some((msg) => msg.id === mensagemId && msg.conteudo === texto));
  const terceiroResp = await requisitar(`/api/tickets/${ticketId}/mensagens`, { token: terceiro.token });
  assert.equal(terceiroResp.status, 403);
  assert.equal(Array.isArray(terceiroResp.dados), false);
});

test('CT-17: listagem, contagem e marcacao de notificacoes respeitam titular', async () => {
  const texto = `CI notificacao ${randomUUID()}`;
  const criadas = await pool.query(
    `INSERT INTO notificacoes ("usuarioId", tipo, titulo, conteudo)
     VALUES ($1, 'aviso', $3, $3), ($2, 'aviso', $3, $3)
     RETURNING id, "usuarioId"`,
    [titular.id, terceiro.id, texto],
  );
  notificacoesCriadas.push(...criadas.rows.map((r) => r.id));
  const idTitular = criadas.rows.find((r) => r.usuarioId === titular.id)?.id;
  const idTerceiro = criadas.rows.find((r) => r.usuarioId === terceiro.id)?.id;
  assert.ok(idTitular && idTerceiro);

  const lista = await requisitar('/api/notificacoes', { token: titular.token });
  assert.equal(lista.status, 200);
  assert.ok(Array.isArray(lista.dados));
  assert.ok(lista.dados.some((n) => n.id === idTitular));
  assert.ok(lista.dados.every((n) => n.usuarioId === titular.id));
  assert.ok(!lista.dados.some((n) => n.id === idTerceiro));

  const antes = await requisitar('/api/notificacoes/nao-lidas', { token: titular.token });
  assert.equal(antes.status, 200);
  assert.ok(antes.dados?.quantidade >= 1);

  const negado = await requisitar(`/api/notificacoes/${idTerceiro}/lida`, {
    method: 'PATCH', token: titular.token,
  });
  assert.equal(negado.status, 404, 'Nao pode marcar notificacao de outro usuario');

  const marcada = await requisitar(`/api/notificacoes/${idTitular}/lida`, {
    method: 'PATCH', token: titular.token,
  });
  assert.equal(marcada.status, 200, JSON.stringify(marcada.dados));
  const { rows } = await pool.query(
    'SELECT "lidaEm" FROM notificacoes WHERE id = $1', [idTitular],
  );
  assert.ok(rows[0]?.lidaEm, 'Leitura nao persistida');

  const depois = await requisitar('/api/notificacoes/nao-lidas', { token: titular.token });
  assert.equal(depois.status, 200);
  assert.equal(depois.dados.quantidade, antes.dados.quantidade - 1);
});

test('CT-22: JSON acima de 10 KB e rejeitado sem criar ticket', async () => {
  const { rows: antes } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [titular.id],
  );
  const resposta = await requisitar('/api/tickets', {
    method: 'POST', token: titular.token,
    body: { titulo: 'Payload extenso QA', assuntoId: 1, descricao: 'x'.repeat(12_000) },
  });
  assert.equal(resposta.status, 413, `Payload extenso nao rejeitado: ${JSON.stringify(resposta.dados)}`);
  const { rows: depois } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [titular.id],
  );
  assert.equal(depois[0].total, antes[0].total);
});
