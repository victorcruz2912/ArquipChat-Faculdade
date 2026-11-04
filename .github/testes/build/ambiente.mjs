/**
 * Testes de integração — suporte compartilhado.
 * Todas as mutações são bloqueadas a menos que a URL aponte para o PostgreSQL
 * LOCAL de nome exato arquip_ci e NODE_ENV=test.
 */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
const requireBackend = createRequire(
  new URL('../../../backend/package.json', import.meta.url)
);

const { Pool } = requireBackend('pg');
const url = new URL(process.env.DATABASE_URL ?? '');
const endereco = url.hostname.toLowerCase();
const base = decodeURIComponent(url.pathname.slice(1));

// Trava contra executar testes que criam registros em um banco institucional.
if (
  process.env.CI !== 'true' ||
  process.env.NODE_ENV !== 'test' ||
  process.env.ARQUIP_TEST_DATABASE !== 'arquip_ci' ||
  base !== 'arquip_ci' ||
  !['127.0.0.1', 'localhost', '::1'].includes(endereco)
) {
  throw new Error('Testes bloqueados: exigido CI=true, NODE_ENV=test, ARQUIP_TEST_DATABASE=arquip_ci e banco local arquip_ci.');
}

const api = (process.env.ARQUIP_TEST_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
if (!['127.0.0.1', 'localhost', '::1'].includes(new URL(api).hostname)) {
  throw new Error('Testes bloqueados: API precisa estar em endereço local.');
}
export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const senhas = 'Senha-CI-2026!';
const idsUsuariosCriados = [];
const idsTicketsCriados = [];

export async function requisitar(caminho, { method = 'GET', token, body } = {}) {
  const resposta = await fetch(`${api}${caminho}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(8000),
  });
  const texto = await resposta.text();
  let dados;
  try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
  return { status: resposta.status, dados };
}

export async function criarCidadao(nome) {
  const email = `ci-${randomUUID()}@example.com`;
  const resposta = await requisitar('/api/auth/cadastro', {
    method: 'POST',
    body: { nome, email, senha: senhas },
  });
  assert.equal(resposta.status, 201, `Falha ao cadastrar fixture: ${JSON.stringify(resposta.dados)}`);
  assert.ok(resposta.dados?.token);
  const id = resposta.dados?.usuario?.id;
  assert.ok(Number.isInteger(id));
  idsUsuariosCriados.push(id);
  return { id, token: resposta.dados.token };
}

export async function criarTicket(usuarioId) {
  const { rows } = await pool.query(
    `INSERT INTO tickets ("usuarioId", "titulo", "status", "atualizadoEm")
     VALUES ($1, $2, 'em_analise', NOW()) RETURNING id`,
    [usuarioId, `Regressao CI ${randomUUID()}`],
  );
  const id = rows[0].id;
  idsTicketsCriados.push(id);
  return id;
}

export async function criarMensagem(ticketId, tipoRemetente, canal, conteudo) {
  const { rows } = await pool.query(
    `INSERT INTO mensagens ("ticketId", "conteudo", "tipoRemetente", "canal", "atualizadoEm")
     VALUES ($1, $2, $3, $4, NOW()) RETURNING id`,
    [ticketId, conteudo, tipoRemetente, canal],
  );
  return rows[0].id;
}

export async function verVistoEm(mensagemId) {
  const { rows } = await pool.query('SELECT "vistoEm" FROM mensagens WHERE id = $1', [mensagemId]);
  return rows[0]?.vistoEm ?? null;
}

export async function conferirApi() {
  const health = await requisitar('/api');
  assert.equal(health.status, 200, 'API não está pronta; iniciar o backend antes dos testes.');
}

export async function loginAdmin() {
  const login = await requisitar('/api/auth/login', {
    method: 'POST',
    body: { email: process.env.ADMIN_EMAIL, senha: process.env.ADMIN_SENHA },
  });
  assert.equal(login.status, 200, `Seed/login admin falhou: ${JSON.stringify(login.dados)}`);
  return login.dados.token;
}

export async function limparFixtures() {
  try {
    if (idsTicketsCriados.length) {
      await pool.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [idsTicketsCriados]);
    }
    if (idsUsuariosCriados.length) {
      await pool.query('DELETE FROM usuarios WHERE id = ANY($1::int[])', [idsUsuariosCriados]);
    }
  } finally {
    await pool.end();
  }
}
