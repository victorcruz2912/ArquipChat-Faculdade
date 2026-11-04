# Meta 2 — Banco & Visual — ArquipChat

> [!NOTE]
> Continuação da documentação de construção do **ArquipChat**. Enquanto a Meta 1 registrou a *fundação* do ambiente, este documento registra a **Meta 2 — Banco & Visual**: a migração para TypeScript, a conexão do Prisma Client, os primeiros CRUDs, a validação de entrada, a *seed* de dados-base e a reorganização do projeto em um monorepo com **npm Workspaces**.
>
> Mantém o mesmo espírito da Meta 1: descreve **o que** foi feito e **por que** cada decisão foi tomada, na ordem em que aconteceu. Não inclui o código-fonte dos controllers/validators (esses são versionados no Git); foca nos comandos de instalação, nas mudanças de arquivos importantes e nos scripts usados para validar cada etapa.

---

## 0. Onboarding — do zero até rodar o projeto

> [!NOTE]
> Pré-requisitos (detalhados na Meta 1): ter **Git**, **Node.js (18+)** e **PostgreSQL** instalados na máquina antes de começar.

### Primeira vez — clonando o projeto

Como a estrutura já existe no repositório remoto, um novo integrante **clona** o projeto (não recria do zero). Diferente da Meta 1 — em que a `main` estava vazia e o remoto foi vinculado manualmente com `git init` + `git remote add` —, agora basta clonar:

```bash
git clone <URL-do-repositorio>           # baixa o repositório e todo o histórico
cd <nome-do-repositorio>                 # entra na pasta criada pelo clone (ajuste o nome, se diferente)
git switch desenvolvimento               # entra na branch de desenvolvimento (não a main)
npm install                              # instala as dependências de TODOS os workspaces de uma vez
```

> [!NOTE]
> O `git clone` já traz todos os arquivos e o histórico — **não** é preciso `git pull` logo em seguida. O `git switch desenvolvimento` cria automaticamente uma branch local que acompanha a remota.

### Depois — mantendo o projeto atualizado

Quem já clonou sincroniza as novidades da equipe assim:

```bash
git pull origin desenvolvimento          # sincroniza com a branch de desenvolvimento
npm install                              # reinstala caso as dependências tenham mudado
```

> [!IMPORTANT]
> O `npm install` lê os `package.json` e baixa tudo automaticamente — não é preciso instalar pacote por pacote. Como o `node_modules` não é versionado, esse passo é sempre necessário ao clonar (e após um `pull` que altere dependências). Por ser um monorepo com Workspaces, um único `install` na **raiz** cobre `backend`, `frontend` e `database`.

Em seguida, preparar o ambiente e o banco:

1. Copiar `.env.example` para `.env` (na raiz) e preencher a `DATABASE_URL` com as credenciais locais.
2. Criar o banco no PostgreSQL (ex.: `arquipchat`), com o mesmo nome usado na `DATABASE_URL`.
3. Aplicar as migrations, gerar o Client e semear os dados-base:

```bash
npm run prisma:migrate -w backend        # aplica as migrations (e já gera o Client)
npm run seed -w database                 # semeia admin + núcleos base
npm run dev -w backend                   # sobe o servidor
```

> [!TIP]
> O flag `-w <workspace>` roda o script de um membro específico do monorepo a partir da raiz. Ex.: `npm run dev -w backend`, `npm run seed -w database`.

---

## 1. Migração de JavaScript para TypeScript

A fundação da Meta 1 usava JavaScript puro (`app.js`, `server.js`). Na Meta 2, o projeto migrou para **TypeScript**, pela razão principal de que o Prisma gera um Client **totalmente tipado** — o editor autocompleta cada campo e cada query, e erros aparecem em tempo de escrita, não em produção. Num projeto institucional com várias tabelas, isso previne muito bug.

### Instalação

```bash
npm install -D typescript tsx @types/node @types/express
npm uninstall nodemon
```

> [!NOTE]
> O **`tsx`** roda arquivos `.ts` diretamente e tem *watch* embutido — ele substitui o `nodemon` (que era só para JS). O `@types/node` e o `@types/express` são os "dicionários" de tipos que ensinam o editor sobre `process`, `req`/`res`, etc.

### `tsconfig.json` (na raiz de `backend/`)

Configuração validada para Node + ES Modules:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": ".",
    "outDir": "./dist",
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "strict": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["**/*.ts"],
  "exclude": ["node_modules", "dist", "generated", "prisma.config.ts"]
}
```

> [!IMPORTANT]
> A dupla `module`/`moduleResolution: "NodeNext"` é o que faz o TypeScript falar a mesma língua de ES Modules do projeto. O `"types": ["node"]` foi adicionado depois (durante a migração para Workspaces) para impedir que o compilador saísse "caçando" tipos automaticamente em `node_modules` — o que gerava erros de `@types/...` não encontrados após o içamento.

### Renomear os arquivos de entrada

`server/app.js` → `server/app.ts` e `server/server.js` → `server/server.ts`.

> [!WARNING]
> **Pegadinha do ES Modules + TypeScript:** dentro do `server.ts`, o import continua com extensão **`.js`**, mesmo o arquivo sendo `.ts`:
> ```ts
> import app from './app.js';   // .js mesmo, NÃO './app.ts'
> ```
> O import aponta para o arquivo que vai *existir depois de compilado* (o `.js`). Escrever `./app.ts` quebra o build.

### Scripts (`backend/package.json`)

```json
"scripts": {
  "dev": "tsx watch server/server.ts",
  "build": "tsc",
  "start": "node dist/server/server.js"
}
```

- `dev` → roda em TypeScript com auto-reload (era o `nodemon`).
- `build` → compila para `dist/`.
- `start` → roda o `.js` **já compilado** (produção).

---

## 2. Conexão do Prisma Client (driver adapter da v7)

O Prisma 7 aposentou o "motor" binário que se conectava ao banco; no lugar, o Client usa um **driver JavaScript real** (o pacote `pg`) mais um compilador de queries em WASM. A consequência prática: agora o driver é ligado na mão, por meio de um **adapter**.

### Instalação

```bash
npm install @prisma/adapter-pg pg
npm install -D @types/pg
```

> [!NOTE]
> Na v7 os *driver adapters* são oficiais (GA) — **não** é preciso ativar nenhuma *preview feature* no schema.

### Instância única do Client — `backend/config/prisma.ts`

Foi criada uma **única** instância do Prisma Client (padrão *singleton*), exportada para o app inteiro reusar. Criar um Client por requisição estouraria o limite de conexões do PostgreSQL; uma instância compartilhada reaproveita o *pool*.

O arquivo, em resumo:
- carrega o `.env` (via `dotenv`, apontando para a raiz);
- cria o adapter `PrismaPg` com a `DATABASE_URL`;
- exporta `const prisma = new PrismaClient({ adapter })`.

> [!IMPORTANT]
> O import do Client vem da pasta **gerada** (`../generated/prisma/client.js`), e **não** de `@prisma/client` — comportamento do novo gerador `prisma-client` da v7.

### Teste da conexão

No `server.ts`, ao subir o servidor, é feito um `prisma.nucleo.count()`. Ver o número de núcleos no terminal prova que o ciclo *app → adapter → pg → PostgreSQL* está fechado.

---

## 3. Primeiros CRUDs (Núcleos, Servidores, Usuários)

Foi estabelecido um **molde de CRUD** reutilizável, seguindo a estrutura: **validator → controller → routes → middleware**. Convenção de nomes: arquivos com nome composto em **PascalCase** (ex.: `NucleoController.ts`, `NucleoRoutes.ts`), e os imports respeitam esse caso exato.

### Padrões comuns a todos os CRUDs

- Códigos de status semânticos: **201** (criado), **400** (entrada inválida), **404** (não encontrado), **409** (conflito).
- Tratamento dos erros do Prisma: **`P2002`** (violação de unicidade) → 409; **`P2025`** (registro inexistente no update) → 404.
- Respostas **nunca** devolvem a senha (uso de `omit: { senha: true }`).

### Núcleos — o CRUD de referência

Listar, buscar, criar, atualizar, **desativar** e **reativar**. O "excluir" é um **soft delete** (regra **[A6]**): não apaga o registro, apenas marca `ativo = false`, e **só** se o núcleo estiver vazio (sem servidores vinculados nem tickets em aberto). A reativação é o caminho oposto (`ativo = true`), exposta como `PATCH /nucleos/:id/reativar`.

### Servidores — transação e relação 1:1

Criar um servidor envolve **dois** inserts (um `usuario` com `nivel = servidor` + um perfil `servidor`), feitos dentro de uma **transação** (`prisma.$transaction`) para garantir atomicidade ("tudo ou nada"). Isso amarra a regra **[A1]** (servidor só existe com `nivel = servidor`). O desativar impede a operação se o servidor tiver tickets ativos (exige reatribuição/encerramento antes).

### Usuários — gestão e eixo `statusConta`

Endpoint de administração com formato próprio (não é cópia do molde): criação de **administrador** (`nivel = admin`), atualização de identidade (nome/email/afiliação) e **bloquear/desbloquear** login, que atua no eixo **`statusConta`** (`ativa`/`bloqueada`) — distinto do `ativo` do servidor. A criação de usuários comuns **não** entra aqui: eles nascem automaticamente pelo fluxo de atendimento (metas futuras).

---

## 4. Validação de entrada com Zod

As "guardas mínimas" iniciais foram substituídas por validação robusta com a biblioteca **Zod**.

### Instalação

```bash
npm install zod
```

### Estrutura

- **Validators** (`validators/*.ts`): definem o *schema* de cada entrada (tipos, tamanhos, formato de email, campos obrigatórios/opcionais).
- **Middleware** `middlewares/Validar.ts` (`validarCorpo`): valida `req.body` **antes** do controller; se falhar, responde **400** com a lista de campos e mensagens; se passar, substitui o corpo pelo dado já validado e normalizado.
- Nas rotas, o middleware entra entre o caminho e o controller, ex.: `router.post('/', validarCorpo(criarNucleoSchema), criarNucleo)`.

> [!NOTE]
> Os limites de tamanho (`@db.VarChar`) permaneceram no banco como **última linha** de integridade, mas a defesa real contra *payloads* grandes é feita na aplicação. Por isso, no `app.ts`, o `express.json()` passou a ter limite: `express.json({ limit: '10kb' })` — recusa corpos grandes **antes** de processá-los.

---

## 5. Seed — dados-base do sistema

A *seed* é um **script** (não passa pelos endpoints) que popula os dados que sempre existem: o **administrador inicial** e os **núcleos base**. É **idempotente** (usa `upsert`: cria se não existe, não duplica se já existe).

### Instalação

```bash
npm install bcryptjs
npm install -D @types/bcryptjs
```

> [!IMPORTANT]
> A senha do admin é gravada **sempre em hash** (bcrypt, custo 10) — nunca em texto puro. Em produção, o email/senha do admin vêm de variáveis de ambiente (`ADMIN_EMAIL`, `ADMIN_SENHA`); o valor padrão no código é só para desenvolvimento.

### Localização e configuração

- O script vive em **`database/seeds/seed.ts`** (o workspace `database`).
- Registrado no `prisma.config.ts` (em `backend/`), dentro de `migrations`:
  ```ts
  seed: "tsx ../database/seeds/seed.ts",
  ```
- O `database/package.json` tem o script: `"seed": "tsx seeds/seed.ts"`.

### Rodar a seed

```bash
npm run seed -w database    # a partir da raiz
# ou o comando nativo do Prisma (de dentro de backend/):
npx prisma db seed
```

> [!WARNING]
> **Comportamento da v7:** diferente de versões anteriores, o `prisma migrate reset` **não** dispara a seed automaticamente. É preciso rodá-la de forma explícita (`npx prisma db seed` ou `npm run seed -w database`). Para conveniência, foi criado um script encadeado:
> ```json
> "prisma:reset": "prisma migrate reset --force && prisma db seed"
> ```

---

## 6. Reorganização em monorepo com npm Workspaces

Como `backend` e `frontend` passaram a ter dependências próprias (o frontend usa **Bootstrap 5** via npm), o projeto foi formalizado como um monorepo com **npm Workspaces** — a "federação" com um governo central na raiz.

### Conceito: *hoisting* (içamento)

O `npm install` na raiz percebe as dependências compartilhadas e as **iça** para um `node_modules` **único** na raiz. As pastas-filhas passam a enxergar as bibliotecas de lá. (O que conflita — ex.: versões diferentes da mesma lib — permanece no `node_modules` local do membro que precisa.) Foi o içamento que **destravou** a seed em `database/`: o `bcryptjs`, içado para a raiz, passou a ser visível também pela pasta `database/`.

### `package.json` da raiz (o governo central)

```json
{
  "name": "arquipchat",
  "version": "1.0.0",
  "private": true,
  "workspaces": ["backend", "frontend", "database"]
}
```

> [!NOTE]
> Todo workspace listado precisa ter o **próprio `package.json`** com um `name`. O `database/package.json` precisou também de `"type": "module"` (senão o *top-level await* da seed quebra).

### Passos do içamento

```bash
# remover os node_modules antigos das pastas-filhas
rmdir /s /q backend\node_modules
rmdir /s /q frontend\node_modules
# remover os lockfiles antigos (o lockfile agora vive na raiz)
del backend\package-lock.json
del frontend\package-lock.json
# UM install na raiz — o içamento
npm install
```

> [!WARNING]
> Antes de apagar os `node_modules`, **pare o servidor** (`Ctrl+C`) — no Windows, arquivos em uso (como o `esbuild.exe` do `tsx`) não podem ser removidos enquanto o `npm run dev` estiver ativo.

### Verificação pós-içamento

De dentro de `backend/`: `npm run prisma:generate` (reconstrói o Client puxando o `prisma` da raiz) e `npm run dev` (o servidor deve subir normalmente). Se ambos rodarem, a fiação sobreviveu.

---

## 7. Scripts importantes (resumo)

`backend/package.json`:

| Script | O que faz |
|---|---|
| `dev` | sobe o servidor em TypeScript com auto-reload (`tsx watch`) |
| `build` | compila o projeto para `dist/` (`tsc`) |
| `start` | roda o `.js` já compilado (produção) |
| `prisma:status` | verifica o estado das migrations / conexão |
| `prisma:migrate` | aplica/gera migrations (`migrate dev`) |
| `prisma:generate` | gera o Prisma Client |
| `prisma:studio` | abre a GUI do banco |
| `prisma:reset` | zera o banco e **re-semeia** (`migrate reset --force && db seed`) |

`database/package.json`: `seed` → roda a *seed* (`tsx seeds/seed.ts`).

---

## 8. Como cada etapa foi validada

- **Conexão com o banco:** `npm run prisma:status` (deve conectar e reportar as migrations) e o `count` de núcleos no boot do servidor.
- **CRUDs:** testados com **Thunder Client** — criar (201), buscar (200/404), atualizar (200/404/409), desativar/reativar. A prova da **transação** do servidor: enviar um POST com matrícula duplicada e confirmar, no **Prisma Studio**, que nenhum usuário órfão foi criado (rollback).
- **Validação:** enviar corpos inválidos (email malformado, campo faltando, texto acima do limite) e confirmar o **400** com detalhes.
- **Seed:** rodar `npm run seed -w database` e conferir admin + núcleos no **Prisma Studio**; rodar de novo e confirmar que não duplica (idempotência).
- **Workspaces:** após o içamento, `npm run dev` e `npm run seed -w database` devem funcionar a partir da estrutura nova.

---

> [!NOTE]
> **Próxima meta:** Meta 3 — Tempo Real (Socket.IO), cujo início (instalação e integração do Socket.IO ao servidor HTTP) será documentado à parte.
