#!/usr/bin/env node
/**
 * Checagem do frontend server-rendered (EJS + JS vanilla).
 * Ignora arquivos .min.js de terceiros; não altera arquivos.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, join, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import ejs from 'ejs';

const raiz = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const arquivos = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
  const arquivo = join(dir, item.name);
  return item.isDirectory() ? arquivos(arquivo) : item.isFile() ? [arquivo] : [];
});

const js = [
  ...arquivos(join(raiz, 'frontend/javascript')),
  ...arquivos(join(raiz, 'frontend/recursos/javascript')),
].filter((f) => extname(f) === '.js' && !basename(f).endsWith('.min.js'));

const templates = arquivos(join(raiz, 'frontend/paginas'))
  .filter((f) => extname(f) === '.ejs');

let falhas = 0;
for (const arquivo of js) {
  const resultado = spawnSync(process.execPath, ['--check', arquivo], { encoding: 'utf8' });
  if (resultado.status !== 0) {
    console.error(`ERRO JS: ${arquivo}\n${resultado.stderr}`);
    falhas++;
  }
}

for (const arquivo of templates) {
  try {
    ejs.compile(readFileSync(arquivo, 'utf8'), { filename: arquivo });
  } catch (erro) {
    console.error(`ERRO EJS: ${arquivo}\n${erro}`);
    falhas++;
  }
}

console.log(`Frontend: ${js.length} JavaScripts e ${templates.length} templates EJS verificados.`);
if (falhas > 0) {
  console.error(`${falhas} arquivo(s) falharam.`);
  process.exitCode = 1;
}
