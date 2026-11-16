import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import {
  conferirApi,
  criarCidadao,
  limparFixtures,
  pool,
} from '../build/ambiente.mjs';

/**
 * CT-18 — download de anexo autorizado / bloqueio para terceiro.
 * Integração real: HTTP multipart -> PostgreSQL -> storage privado -> HTTP download.
 * O helper ambiente.mjs impede execução fora de CI, NODE_ENV=test,
 * PostgreSQL local arquip_ci e API local.
 *
 * Este teste usa somente contas e arquivo sintéticos; não consulta banco institucional.
 */
const api = (process.env.ARQUIP_TEST_BASE_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '');
const raiz = process.cwd(); // O workflow executa o Node na raiz do repositório.
const raizStorage = path.resolve(raiz, 'database', 'storage', 'anexos');
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mMQCVgAAAGAAQUsl1noAAAAAElFTkSuQmCC',
  'base64',
);

let titular;
let terceiro;
let assuntoId;
const ticketsCriados = [];

function respostaGet(caminho, token) {
  return fetch(`${api}${caminho}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(8000),
  });
}

before(async () => {
  // O storage padrão é usado exclusivamente no ambiente efêmero de CI.
  assert.equal(process.env.UPLOAD_DIR ?? '', '', 'CT-18 requer storage padrão isolado do CI');
  assert.ok(path.basename(raiz) === 'ArquipChat-Faculdade' ||
    path.basename(raiz) === 'ArquipChat-Faculdade-Git',
  'Execute o CT-18 a partir da raiz do ArquipChat');

  await conferirApi();
  titular = await criarCidadao('Pessoa Qa Titular');
  terceiro = await criarCidadao('Pessoa Qa Visitante');

  const { rows } = await pool.query(
    `SELECT id FROM assuntos
      WHERE nome = $1 AND ativo = TRUE AND "sistemaExterno" IS NULL
      LIMIT 1`,
    ['Outros assuntos'],
  );
  assert.equal(rows.length, 1, 'Seed de teste não contém o assunto Outros assuntos');
  assuntoId = rows[0].id;
});

after(async () => {
  try {
    if (ticketsCriados.length) {
      const { rows } = await pool.query(
        `SELECT "ticketId", caminho FROM anexos WHERE "ticketId" = ANY($1::int[])`,
        [ticketsCriados],
      );
      const arquivosParaLimpar = [];

      for (const row of rows) {
        // Limpeza limitada ao caminho previsível do anexo sintético criado aqui.
        const prefixo = `tickets/${row.ticketId}/solicitacao/`;
        assert.ok(row.caminho.startsWith(prefixo), 'Chave de storage inesperada na limpeza');
        const absoluto = path.resolve(raizStorage, row.caminho);
        assert.ok(absoluto.startsWith(raizStorage + path.sep), 'Arquivo fora do storage isolado');
        arquivosParaLimpar.push(absoluto);
      }

      await pool.query('DELETE FROM tickets WHERE id = ANY($1::int[])', [ticketsCriados]);
      await Promise.all(arquivosParaLimpar.map((arquivo) => rm(arquivo, { force: true })));
    }
  } finally {
    await limparFixtures();
  }
});

test('CT-18: titular baixa anexo; terceiro e visitante sem JWT não obtêm o arquivo', async () => {
  const form = new FormData();
  form.set('titulo', `Teste Qa Anexo ${randomUUID().slice(0, 8)}`);
  form.set('assuntoId', String(assuntoId));
  form.set('descricao', 'Solicitacao ficticia para testar controle de acesso ao download.');
  form.set('anexos', new Blob([png], { type: 'image/png' }), 'evidencia-ct18.png');

  const criacao = await fetch(`${api}/api/tickets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${titular.token}` },
    body: form, // fetch define o Content-Type multipart e boundary automaticamente.
    signal: AbortSignal.timeout(10000),
  });
  const dadosCriacao = await criacao.json();
  if (Number.isInteger(dadosCriacao?.id)) ticketsCriados.push(dadosCriacao.id);
  assert.equal(criacao.status, 201, `Ticket com anexo não criado: ${JSON.stringify(dadosCriacao)}`);
  assert.ok(Number.isInteger(dadosCriacao.id));
  assert.equal(dadosCriacao.usuarioId, titular.id);

  const { rows } = await pool.query(
    'SELECT id, "ticketId", "nomeArquivo", "tipoMime", tamanho, caminho FROM anexos WHERE "ticketId" = $1',
    [dadosCriacao.id],
  );
  assert.equal(rows.length, 1, 'Anexo não persistido no PostgreSQL');
  const anexo = rows[0];
  assert.equal(anexo.ticketId, dadosCriacao.id);
  assert.equal(anexo.nomeArquivo, 'evidencia-ct18.png');
  assert.equal(anexo.tipoMime, 'image/png');
  assert.equal(anexo.tamanho, png.length);

  const rota = `/api/anexos/${anexo.id}`;

  // Primeiro garante que o recurso legítimo pode ser baixado pelo titular.
  const autorizado = await respostaGet(rota, titular.token);
  assert.equal(autorizado.status, 200, 'Titular não conseguiu baixar o próprio anexo');
  assert.equal(autorizado.headers.get('x-content-type-options'), 'nosniff');
  assert.match(autorizado.headers.get('cache-control') ?? '', /no-store/);
  assert.match(autorizado.headers.get('content-type') ?? '', /^image\/png/i);
  const bytes = Buffer.from(await autorizado.arrayBuffer());
  assert.deepEqual(bytes, png, 'Bytes retornados não correspondem ao anexo original');

  // CT-18: ID do anexo sozinho não autoriza acesso ao arquivo.
  const naoAutorizado = await respostaGet(rota, terceiro.token);
  assert.equal(naoAutorizado.status, 403, 'Usuário de outro ticket deveria receber HTTP 403');
  const corpoNegado = Buffer.from(await naoAutorizado.arrayBuffer());
  assert.notDeepEqual(corpoNegado, png, 'Resposta negada não pode conter os bytes do anexo');

  const semToken = await respostaGet(rota);
  assert.equal(semToken.status, 401, 'Download sem JWT deveria receber HTTP 401');
  const corpoSemToken = Buffer.from(await semToken.arrayBuffer());
  assert.notDeepEqual(corpoSemToken, png, 'Resposta sem JWT não pode conter o arquivo');
});
