import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import {
  conferirApi, criarCidadao, limparFixtures, loginAdmin, pool, requisitar,
} from '../build/ambiente.mjs';

/**
 * CT-13, CT-19, CT-20, CT-23, CT-24.
 * Executar SOMENTE no ambiente efemero protegido por ambiente.mjs.
 * Nenhum registro institucional e alterado.
 */
const baseUrl = (process.env.ARQUIP_TEST_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const EMAIL_SERVIDOR = 'robson.santos@arquip.exemplo.com';
const SENHA_SEED = 'teste1234';
let dono, terceiro, servidor, adminToken, assuntoId, nucleoId;
const tickets = [];
const nucleos = [];

async function abrirTicket(rotulo) {
  const resp = await requisitar('/api/tickets', {
    method: 'POST', token: dono.token,
    body: { titulo: `Teste Qa ${rotulo} ${randomUUID().slice(0, 8)}`, assuntoId,
      descricao: 'Solicitacao sintetica para verificacao automatizada.' },
  });
  if (Number.isInteger(resp.dados?.id)) tickets.push(resp.dados.id);
  assert.equal(resp.status, 201, JSON.stringify(resp.dados));
  assert.equal(resp.dados?.status, 'aberto');
  return resp.dados.id;
}

async function assumir(id) {
  const resp = await requisitar(`/api/tickets/${id}/assumir`, { method: 'PATCH', token: servidor.token });
  assert.equal(resp.status, 200, JSON.stringify(resp.dados));
}

async function responder(id, conteudo) {
  return requisitar(`/api/tickets/${id}/respostas`, {
    method: 'POST', token: servidor.token, body: { conteudo },
  });
}

before(async () => {
  await conferirApi();
  dono = await criarCidadao('Pessoa Qa Principal');
  terceiro = await criarCidadao('Pessoa Qa Externa');
  adminToken = await loginAdmin();
  const { rows } = await pool.query(
    `SELECT a.id AS "assuntoId", n.id AS "nucleoId" FROM assuntos a
     JOIN nucleos n ON n.id = a."nucleoId"
     WHERE a.nome = $1 AND a.ativo = TRUE AND n.sigla = $2 AND n.ativo = TRUE`,
    ['Problema de acesso ao sistema', 'NUSIST'],
  );
  assert.equal(rows.length, 1, 'Assunto e nucleo da seed nao encontrados');
  assuntoId = rows[0].assuntoId;
  nucleoId = rows[0].nucleoId;
  const resp = await requisitar('/api/auth/login', {
    method: 'POST', body: { email: EMAIL_SERVIDOR, senha: SENHA_SEED },
  });
  assert.equal(resp.status, 200, `Login do servidor da seed falhou: ${JSON.stringify(resp.dados)}`);
  servidor = { token: resp.dados.token };
});

after(async () => {
  try {
    if (tickets.length) {
      await pool.query('DELETE FROM notificacoes WHERE "ticketId" = ANY($1::int[])', [tickets]);
      await pool.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [tickets]);
    }
    if (nucleos.length) {
      await pool.query('DELETE FROM nucleos WHERE id = ANY($1::int[])', [nucleos]);
    }
  } finally {
    await limparFixtures();
  }
});

test('CT-13: resposta autorizada e persistida no historico do ticket', async () => {
  const id = await abrirTicket('Resposta');
  await assumir(id);
  const conteudo = `Resposta de integracao ${randomUUID()}`;
  const resp = await responder(id, conteudo);
  assert.equal(resp.status, 201, JSON.stringify(resp.dados));
  assert.equal(resp.dados?.conteudo, conteudo);
  assert.equal(resp.dados?.ticketId, id);
  const { rows } = await pool.query(
    'SELECT conteudo, canal FROM mensagens WHERE id = $1 AND "ticketId" = $2',
    [resp.dados.id, id],
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].conteudo, conteudo);
  assert.equal(rows[0].canal, 'assincrono');
  const historico = await requisitar(`/api/tickets/${id}/mensagens`, { token: dono.token });
  assert.equal(historico.status, 200, JSON.stringify(historico.dados));
  assert.ok(Array.isArray(historico.dados));
  assert.ok(historico.dados.some(m => m.id === resp.dados.id));
});

test('CT-19: arquivo com extensao PNG e bytes invalidos e rejeitado', async () => {
  const { rows: antes } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [dono.id],
  );
  const form = new FormData();
  form.set('titulo', 'Teste Qa Arquivo Invalido');
  form.set('assuntoId', String(assuntoId));
  form.set('descricao', 'Tentativa sintetica de upload invalido');
  form.set('anexos', new Blob([Buffer.from('nao-e-um-png')], { type: 'image/png' }), 'arquivo-invalido.png');
  const raw = await fetch(`${baseUrl}/api/tickets`, {
    method: 'POST', headers: { Authorization: `Bearer ${dono.token}` },
    body: form, signal: AbortSignal.timeout(10_000),
  });
  const texto = await raw.text();
  let dados; try { dados = JSON.parse(texto); } catch { dados = texto; }
  if (Number.isInteger(dados?.id)) tickets.push(dados.id); // limpar mesmo se a implementacao estiver incorreta
  assert.equal(raw.status, 415, `Arquivo com assinatura invalida aceito: ${texto}`);
  const { rows: depois } = await pool.query(
    'SELECT COUNT(*)::int AS total FROM tickets WHERE "usuarioId" = $1', [dono.id],
  );
  assert.equal(depois[0].total, antes[0].total, 'Upload invalido nao pode persistir ticket');
});

test('CT-20: gestao de nucleo exige permissao e persiste inclusao e alteracao', async () => {
  const codigo = randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
  const body = { nome: `Nucleo Qa ${codigo}`, sigla: `QA${codigo}`,
    email: `qa-${codigo.toLowerCase()}@example.com`, descricao: 'Criado somente em CI' };
  const bloqueado = await requisitar('/api/nucleos', { method: 'POST', token: dono.token, body });
  assert.equal(bloqueado.status, 403, JSON.stringify(bloqueado.dados));
  const criado = await requisitar('/api/nucleos', { method: 'POST', token: adminToken, body });
  if (Number.isInteger(criado.dados?.id)) nucleos.push(criado.dados.id);
  assert.equal(criado.status, 201, JSON.stringify(criado.dados));
  assert.equal(criado.dados.sigla, body.sigla);
  const id = criado.dados.id;
  const negada = await requisitar(`/api/nucleos/${id}`, {
    method: 'PUT', token: dono.token, body: { descricao: 'Nao permitida' },
  });
  assert.equal(negada.status, 403);
  const alterado = await requisitar(`/api/nucleos/${id}`, {
    method: 'PUT', token: adminToken, body: { descricao: 'Alteracao validada em CI' },
  });
  assert.equal(alterado.status, 200, JSON.stringify(alterado.dados));
  const { rows } = await pool.query('SELECT descricao FROM nucleos WHERE id = $1', [id]);
  assert.equal(rows[0]?.descricao, 'Alteracao validada em CI');
});

test('CT-23: resposta gera notificacao persistida para o titular', async () => {
  const id = await abrirTicket('Notificacao');
  await assumir(id);
  // A assuncao tambem pode gerar notificacao assincrona. Isolar pelo tipo da resposta.
  const resp = await responder(id, `Mensagem para notificar ${randomUUID()}`);
  assert.equal(resp.status, 201, JSON.stringify(resp.dados));
  let encontrada = null;
  for (let i = 0; i < 30; i++) {
    const { rows } = await pool.query(
      `SELECT id, tipo, "usuarioId", "ticketId", titulo FROM notificacoes
       WHERE "ticketId" = $1 AND "usuarioId" = $2 AND titulo = $3
       ORDER BY id DESC LIMIT 1`,
      [id, dono.id, 'Sua vez de responder'],
    );
    if (rows.length) { encontrada = rows[0]; break; }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(encontrada, 'Notificacao de resposta nao persistida no PostgreSQL');
  const lista = await requisitar('/api/notificacoes', { token: dono.token });
  assert.equal(lista.status, 200);
  assert.ok(Array.isArray(lista.dados));
  assert.ok(lista.dados.some(n => n.id === encontrada.id));
});

test('CT-24: regressao impede leitura de ticket e mensagens alheias', async () => {
  const id = await abrirTicket('Regressao');
  const semToken = await requisitar('/api/tickets/meus');
  assert.equal(semToken.status, 401);
  const filaNegada = await requisitar('/api/tickets/fila', { token: dono.token });
  assert.equal(filaNegada.status, 403);
  const ticketNegado = await requisitar(`/api/tickets/${id}`, { token: terceiro.token });
  assert.equal(ticketNegado.status, 403, JSON.stringify(ticketNegado.dados));
  const mensagensNegadas = await requisitar(`/api/tickets/${id}/mensagens`, { token: terceiro.token });
  assert.equal(mensagensNegadas.status, 403, JSON.stringify(mensagensNegadas.dados));
  const proprio = await requisitar(`/api/tickets/${id}`, { token: dono.token });
  assert.equal(proprio.status, 200);
});
