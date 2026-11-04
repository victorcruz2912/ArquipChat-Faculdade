# ArquipChat — diagnóstico e implantação inicial de CI (20/10/2026)

## O que existe no projeto

- **npm workspaces:** `backend`, `frontend`, `database`. Existe `package-lock.json` na raiz (lockfile v3). Utilizar **`npm ci` na raiz**, não três instalações independentes.
- **Backend:** Node.js, Express 5, TypeScript 7, módulos ESM/NodeNext, Prisma 7, PostgreSQL, Socket.IO. Script `npm run build -w backend` executa `tsc`.
- **Prisma:** configuração localizada em `backend/prisma.config.ts`, schema em `database/prisma/schema.prisma` e 12 migrations em `database/migrations/`. Generator `prisma-client` gera para `backend/generated`.
- **Migração:** `npm run prisma:deploy -w backend` usa `prisma migrate deploy` e executa automaticamente `postprisma:deploy` (`prisma generate`). **Não usar `prisma:migrate`/`migrate dev` em CI.**
- **Seed:** `npm run seed -w database`. Contém dados de demonstração e contas de teste. Executar **somente** no PostgreSQL descartável do CI, jamais automaticamente em produção.
- **Frontend:** EJS, CSS, JavaScript sem bundler. Não existe script real de `frontend build`. Recomendamos validação de sintaxe JS + compilação de templates EJS.
- **Testes automatizados:** o ZIP não contém arquivos `.test.*`, `.spec.*` nem script `npm test`. Este pipeline **não promete cobertura de testes de regras de negócio** (AC-013, AC-016, AC-023 ainda exigem testes reais automatizados futuros).
- **CD:** ainda não há destino/runner/segredos de deploy configurados. **Não** automatizar deploy institucional nesta primeira fase.

## Primeira versão do CI proposta

Em um runner `ubuntu-latest`, para pushes/PRs em `desenvolvimento` e `main`, além de execução manual:

1. Checkout da branch e Node.js **22**, compatível com o requisito do Prisma 7 do lockfile.
2. `npm ci`, instalado com base no lockfile raiz.
3. `prisma validate`, usando explicitamente `backend/prisma.config.ts` via workspace.
4. Serviço `postgres:16-alpine` descartável com `DATABASE_URL` de teste, disponível **só durante o job**.
5. `prisma migrate deploy` para aplicar as 12 migrations no banco temporário + `prisma generate` por post-script.
6. `prisma migrate status` para validar que migrations estão aplicadas, seguido de `prisma migrate diff --exit-code` para flagrar divergências entre schema e banco (para recursos representáveis no Prisma).
7. `tsc` (`npm run build -w backend`).
8. Checagem de JS vanilla e compilação EJS (teste `testes/build/frontend.mjs`).
9. Seed **somente** no banco temporário.
10. Smoke test real do backend (`GET /api`) com HTTP 200 e mensagem esperada, sem expor servidor na rede.

### Teste local equivalente (PostgreSQL próprio de desenvolvimento)

```powershell
npm ci
npm exec --workspace backend -- prisma validate --config prisma.config.ts
npm run prisma:deploy -w backend
npm run prisma:status -w backend
npm exec --workspace backend -- prisma migrate diff --config prisma.config.ts --from-config-datasource --to-schema ../database/prisma/schema.prisma --exit-code
npm run build -w backend
node testes/build/frontend.mjs
```

**Atenção:** `prisma:deploy` e `seed` fazem escrita na URL de banco indicada. No GitHub Actions isso está isolado, mas **não execute localmente apontando ao banco de produção/institucional**. Não copie a `DATABASE_URL` real para o YAML.

## Cuidados e limitações

- O YAML contém **apenas credenciais fictícias, descartáveis, exclusivamente do PostgreSQL do job**; não são credenciais institucionais.
- Para PRs de forks, o CI não precisa ler secrets; por padrão usa banco temporário e constantes de teste.
- `npm ci` depende de acesso ao registro npm; os pacotes são baixados normalmente no GitHub. O ambiente de revisão presente teve falha `EAI_AGAIN`, impossibilitando validação de dependências e do build final.
- Não rodamos `prisma migrate reset` nem `migrate dev`; não há alteração de base existente.
- O EJS é compilado sintaticamente, **não renderizado** em conjunto com rotas/dados reais; `node --check` só valida sintaxe JS.
- Smoke test `/api` demonstra inicialização/HTTP. Ainda faltam testes de autenticação, autorização, tickets, Socket.IO, concorrência, expiração e anexos.
- Para bloquear merges quando o CI falha, configurar *Settings → Branches/Rulesets → Require status checks to pass* após a primeira execução.
- As branches de gatilho no YAML são `desenvolvimento` e `main`; adapte se o GitHub usar `develop`.
- Existe um `frontend/package-lock.json` secundário, mas o lockfile **raiz** é a referência do monorepo npm; evitar `npm ci` dentro do frontend separadamente.

## Roadmap pós-primeiro CI verde

1. Adicionar `node --test` ou Vitest com scripts reais (`npm test`), incluindo regressões AC-013/016/019/023 e revisão de cenários simultâneos.
2. Validar APIs com dados efêmeros e autenticação real de testes.
3. Acrescentar checks de segurança (`npm audit`, Dependabot) com critério de severidade/triagem apropriado.
4. Testes de Socket.IO + chamadas concorrentes em PostgreSQL temporário.
5. Separar jobs para execução paralela se o pipeline ficar lento.
6. Só após definir servidor/VM, segredos, proxy reverso, storage de anexos e procedimento de rollback: preparar CD de homologação e, depois, produção com aprovação.
