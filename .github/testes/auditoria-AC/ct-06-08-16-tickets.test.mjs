import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  conferirApi,
  criarCidadao,
  limparFixtures,
  pool,
  requisitar,
} from '../build/ambiente.mjs';

// Integracao real HTTP + PostgreSQL. O helper ambiente.mjs bloqueia
// execucao fora do ambiente descartavel CI + arquip_ci.
let usuarioA;
let usuarioB;
let assuntoId;
const ticketsCriados = [];

before(async () => {
  await conferirApi();
  usuarioA = await criarCidadao('Cidadão QA A');
  usuarioB = await criarCidadao('Cidadão QA B');

  // A seed do projeto garante o assunto "Outros assuntos", sem
  // referencia externa obrigatoria.
  const { rows } = await pool.query(`
    SELECT id
    FROM assuntos
    WHERE nome = $1 AND ativo = TRUE AND "sistemaExterno" IS NULL
    LIMIT 1
  `, ['Outros assuntos']);
  assert.equal(rows.length, 1, 'Seed de QA: assunto Outros assuntos nao encontrado');
  assuntoId = rows[0].id;
});

after(async () => {
  try {
    // Tickets precisam ser excluidos antes dos usuarios (FK RESTRICT).
    if (ticketsCriados.length) {
      await pool.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [ticketsCriados]);
    }
  } finally {
    await limparFixtures();
  }
});

async function abrirTicket(usuario, identificador) {
  const titulo = `Teste QA ${identificador} ${randomUUID().slice(0, 8)}`;
  const descricao = 'Solicitacao sintetica criada pelo workflow de testes.';
  const resposta = await requisitar('/api/tickets', {
    method: 'POST',
    token: usuario.token,
    body: { titulo, assuntoId, descricao },
  });
  // Registrar primeiro para garantir limpeza mesmo quando outra assercao falhar.
  if (Number.isInteger(resposta.dados?.id)) {
    ticketsCriados.push(resposta.dados.id);
  }
  assert.equal(resposta.status, 201, `Falha na criacao: ${JSON.stringify(resposta.dados)}`);
  assert.ok(Number.isInteger(resposta.dados?.id), 'Resposta sem id de ticket');
  return { id: resposta.dados.id, titulo, descricao, resposta: resposta.dados };
}

test('CT-06: POST /api/tickets cria e persiste o ticket do usuario', async () => {
  const ticket = await abrirTicket(usuarioA, 'CT06');
  assert.equal(ticket.resposta.usuarioId, usuarioA.id);
  assert.equal(ticket.resposta.titulo, ticket.titulo);
  assert.equal(ticket.resposta.assuntoId, assuntoId);

  const { rows } = await pool.query(
    'SELECT id, "usuarioId", "assuntoId", titulo, descricao FROM tickets WHERE id = $1',
    [ticket.id],
  );
  assert.equal(rows.length, 1, 'Ticket criado nao foi persistido');
  assert.equal(rows[0].usuarioId, usuarioA.id);
  assert.equal(rows[0].assuntoId, assuntoId);
  assert.equal(rows[0].titulo, ticket.titulo);
  assert.equal(rows[0].descricao, ticket.descricao);
});

test('CT-08: GET /api/tickets/meus lista apenas tickets do titular', async () => {
  const ticketA = await abrirTicket(usuarioA, 'CT08-A');
  const ticketB = await abrirTicket(usuarioB, 'CT08-B');

  const meusA = await requisitar('/api/tickets/meus', { token: usuarioA.token });
  assert.equal(meusA.status, 200);
  assert.ok(Array.isArray(meusA.dados));
  assert.ok(meusA.dados.some((t) => t.id === ticketA.id), 'Ticket proprio nao listado');
  assert.ok(meusA.dados.every((t) => t.usuarioId === usuarioA.id), 'Listagem trouxe ticket de terceiro');
  assert.ok(!meusA.dados.some((t) => t.id === ticketB.id), 'Listagem vazou ticket de terceiro');

  const meusB = await requisitar('/api/tickets/meus', { token: usuarioB.token });
  assert.equal(meusB.status, 200);
  assert.ok(Array.isArray(meusB.dados));
  assert.ok(meusB.dados.some((t) => t.id === ticketB.id));
  assert.ok(meusB.dados.every((t) => t.usuarioId === usuarioB.id));
  assert.ok(!meusB.dados.some((t) => t.id === ticketA.id));
});

test('CT-16: ticket e mensagens de terceiro negados sem vazamento', async () => {
  const privado = await abrirTicket(usuarioB, 'CT16');

  // Confirma que o ticket existe e e acessivel ao proprio titular.
  const titular = await requisitar(`/api/tickets/${privado.id}`, { token: usuarioB.token });
  assert.equal(titular.status, 200);
  assert.equal(titular.dados?.id, privado.id);

  const acessoIndevido = await requisitar(`/api/tickets/${privado.id}`, {
    token: usuarioA.token,
  });
  assert.equal(acessoIndevido.status, 403, JSON.stringify(acessoIndevido.dados));
  assert.equal(Object.hasOwn(acessoIndevido.dados ?? {}, 'titulo'), false);
  assert.equal(Object.hasOwn(acessoIndevido.dados ?? {}, 'usuario'), false);

  const mensagens = await requisitar(`/api/tickets/${privado.id}/mensagens`, {
    token: usuarioA.token,
  });
  assert.equal(mensagens.status, 403, JSON.stringify(mensagens.dados));
  assert.equal(Array.isArray(mensagens.dados), false, 'Historico nao pode ser retornado');
});
