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

/**
 * CT-10 / CT-11 / CT-12 — integração HTTP + PostgreSQL.
 * O helper ambiente.mjs bloqueia qualquer execução fora do banco arquip_ci
 * local, CI=true e NODE_ENV=test. Os dados usados aqui são sintéticos.
 *
 * A seed cria dois servidores ativos do núcleo NUSIST (Robson e Guilherme)
 * e o assunto "Problema de acesso ao sistema", que abre tickets na fila.
 * As contas da seed são apenas autenticadas; seus registros não são alterados.
 */
const EMAIL_SERVIDOR_A = 'robson.santos@arquip.exemplo.com';
const EMAIL_SERVIDOR_B = 'gui.machado@arquip.exemplo.com';
const SENHA_SEED_CI = 'teste1234';

let solicitante;
let servidorA;
let servidorB;
let assuntoId;
let nucleoId;
const ticketsCriados = [];

async function loginServidor(email) {
  const resposta = await requisitar('/api/auth/login', {
    method: 'POST',
    body: { email, senha: SENHA_SEED_CI },
  });
  assert.equal(
    resposta.status,
    200,
    `Login do servidor da seed falhou (${email}): ${JSON.stringify(resposta.dados)}`,
  );
  assert.equal(resposta.dados?.usuario?.nivel, 'servidor');
  assert.equal(typeof resposta.dados?.token, 'string');

  const { rows } = await pool.query(
    `SELECT s.id AS "servidorId", s.ativo, ns."nucleoId"
       FROM servidores s
       JOIN usuarios u ON u.id = s."usuarioId"
       JOIN nucleo_servidor ns ON ns."servidorId" = s.id
      WHERE u.email = $1 AND ns."nucleoId" = $2`,
    [email, nucleoId],
  );
  assert.equal(rows.length, 1, `Servidor da seed sem vínculo único ao núcleo: ${email}`);
  assert.equal(rows[0].ativo, true, `Servidor inativo na seed: ${email}`);

  return { token: resposta.dados.token, id: rows[0].servidorId };
}

async function abrirTicket(etiqueta) {
  const titulo = `QA-${etiqueta}-${randomUUID().slice(0, 8)}`;
  const resposta = await requisitar('/api/tickets', {
    method: 'POST',
    token: solicitante.token,
    body: {
      titulo,
      assuntoId,
      descricao: 'Ticket sintético para validar atribuição e ciclo de vida.',
    },
  });
  // Registrar antes das asserções para tentar limpar mesmo em caso de falha.
  if (Number.isInteger(resposta.dados?.id)) {
    ticketsCriados.push(resposta.dados.id);
  }
  assert.equal(resposta.status, 201, `Criação falhou: ${JSON.stringify(resposta.dados)}`);
  assert.ok(Number.isInteger(resposta.dados?.id));
  assert.equal(resposta.dados.status, 'aberto', 'Assunto com núcleo ativo deve abrir na fila');
  assert.equal(resposta.dados.nucleoId, nucleoId);
  assert.equal(resposta.dados.servidorId, null);
  return resposta.dados.id;
}

async function consultarTicketBanco(id) {
  const { rows } = await pool.query(
    `SELECT id, status, "servidorId", "nucleoId", "encerradoEm", "canceladoEm"
       FROM tickets WHERE id = $1`,
    [id],
  );
  assert.equal(rows.length, 1, `Ticket ${id} não encontrado no banco`);
  return rows[0];
}

async function historicoAtribuicao(id) {
  const { rows } = await pool.query(
    `SELECT "servidorId", "saiuEm" FROM ticket_servidor WHERE "ticketId" = $1`,
    [id],
  );
  return rows;
}

async function alterar(id, acao, token) {
  return requisitar(`/api/tickets/${id}/${acao}`, { method: 'PATCH', token });
}

before(async () => {
  await conferirApi();

  const { rows } = await pool.query(
    `SELECT a.id AS "assuntoId", n.id AS "nucleoId"
       FROM assuntos a
       JOIN nucleos n ON n.id = a."nucleoId"
      WHERE a.nome = $1 AND a.ativo = TRUE AND n.ativo = TRUE AND n.sigla = $2`,
    ['Problema de acesso ao sistema', 'NUSIST'],
  );
  assert.equal(rows.length, 1, 'Assunto/NUSIST da seed não encontrado ou inativo');
  assuntoId = rows[0].assuntoId;
  nucleoId = rows[0].nucleoId;

  solicitante = await criarCidadao('Pessoa QA — ciclo de vida de tickets');
  servidorA = await loginServidor(EMAIL_SERVIDOR_A);
  servidorB = await loginServidor(EMAIL_SERVIDOR_B);
  assert.notEqual(servidorA.id, servidorB.id, 'CT-11 requer dois servidores diferentes');
});

after(async () => {
  try {
    if (ticketsCriados.length) {
      // Histórico ticket_servidor possui ON DELETE CASCADE.
      await pool.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [ticketsCriados]);
    }
  } finally {
    // Remove somente cidadãos criados por criarCidadao e encerra o pool.
    await limparFixtures();
  }
});

test('CT-10: servidor do núcleo assume ticket aberto com atribuição persistida', async () => {
  const id = await abrirTicket('CT10');
  const resposta = await alterar(id, 'assumir', servidorA.token);
  assert.equal(resposta.status, 200, JSON.stringify(resposta.dados));
  assert.equal(resposta.dados?.id, id);
  assert.equal(resposta.dados?.status, 'em_atendimento');
  assert.equal(resposta.dados?.servidorId, servidorA.id);

  const ticket = await consultarTicketBanco(id);
  assert.equal(ticket.status, 'em_atendimento');
  assert.equal(ticket.servidorId, servidorA.id);

  const historico = await historicoAtribuicao(id);
  assert.equal(historico.length, 1, 'A atribuição deve criar um único registro de auditoria');
  assert.equal(historico[0].servidorId, servidorA.id);
  assert.equal(historico[0].saiuEm, null);
});

test('CT-11: duas tentativas simultâneas não geram dupla atribuição', async () => {
  const id = await abrirTicket('CT11');

  // Envia duas requisições sem aguardar a primeira; o banco define a vencedora.
  const [respostaA, respostaB] = await Promise.all([
    alterar(id, 'assumir', servidorA.token),
    alterar(id, 'assumir', servidorB.token),
  ]);
  assert.deepEqual(
    [respostaA.status, respostaB.status].sort((a, b) => a - b),
    [200, 409],
    `Esperado um sucesso e um conflito. A=${JSON.stringify(respostaA)} B=${JSON.stringify(respostaB)}`,
  );

  const vencedorId = respostaA.status === 200 ? servidorA.id : servidorB.id;
  const ticket = await consultarTicketBanco(id);
  assert.equal(ticket.status, 'em_atendimento');
  assert.equal(ticket.servidorId, vencedorId, 'Servidor persistido deve ser o vencedor');

  const historico = await historicoAtribuicao(id);
  assert.equal(historico.length, 1, 'Corrida não pode gerar dois históricos de assunção');
  assert.equal(historico[0].servidorId, vencedorId);
  assert.equal(historico[0].saiuEm, null);
});

test('CT-12: somente transições válidas de pendente, retomar, cancelar e encerrar persistem', async () => {
  // Cancelamento é permitido ANTES da assunção.
  const naoAssumido = await abrirTicket('CT12-CANCELAR');
  const cancelamento = await alterar(naoAssumido, 'cancelar', solicitante.token);
  assert.equal(cancelamento.status, 200, JSON.stringify(cancelamento.dados));
  assert.equal(cancelamento.dados?.status, 'cancelado');
  const canceladoBanco = await consultarTicketBanco(naoAssumido);
  assert.equal(canceladoBanco.status, 'cancelado');
  assert.notEqual(canceladoBanco.canceladoEm, null);
  assert.equal(canceladoBanco.servidorId, null);

  const assumirCancelado = await alterar(naoAssumido, 'assumir', servidorA.token);
  assert.equal(assumirCancelado.status, 409, 'Não pode assumir ticket cancelado');

  // Um ticket com atendente pode ir para pendente, retornar e ser encerrado.
  const assumido = await abrirTicket('CT12-ATENDIMENTO');
  const inicio = await alterar(assumido, 'assumir', servidorA.token);
  assert.equal(inicio.status, 200, JSON.stringify(inicio.dados));
  assert.equal(inicio.dados?.status, 'em_atendimento');

  const pendente = await alterar(assumido, 'pendente', servidorA.token);
  assert.equal(pendente.status, 200, JSON.stringify(pendente.dados));
  assert.equal(pendente.dados?.status, 'pendente');
  assert.equal((await consultarTicketBanco(assumido)).status, 'pendente');

  const retomado = await alterar(assumido, 'retomar', servidorA.token);
  assert.equal(retomado.status, 200, JSON.stringify(retomado.dados));
  assert.equal(retomado.dados?.status, 'em_atendimento');
  assert.equal((await consultarTicketBanco(assumido)).status, 'em_atendimento');

  const encerrado = await alterar(assumido, 'encerrar', servidorA.token);
  assert.equal(encerrado.status, 200, JSON.stringify(encerrado.dados));
  assert.equal(encerrado.dados?.status, 'encerrado');

  const encerradoBanco = await consultarTicketBanco(assumido);
  assert.equal(encerradoBanco.status, 'encerrado');
  assert.equal(encerradoBanco.servidorId, servidorA.id);
  assert.notEqual(encerradoBanco.encerradoEm, null);

  const cancelarEncerrado = await alterar(assumido, 'cancelar', solicitante.token);
  assert.equal(cancelarEncerrado.status, 409, 'Ticket encerrado não pode ser cancelado');

  const retomarEncerrado = await alterar(assumido, 'retomar', servidorA.token);
  assert.equal(retomarEncerrado.status, 403, 'Ticket encerrado não pode ser retomado');
  assert.equal((await consultarTicketBanco(assumido)).status, 'encerrado');
});
