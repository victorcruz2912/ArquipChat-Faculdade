# Configuração do Ambiente — ArquipChat

> [!NOTE]
> Documentação do processo de configuração do ambiente de desenvolvimento do **ArquipChat**, um sistema de atendimento em tempo real (chatbot + roteamento para atendentes humanos) para uso institucional.
>
> Este documento registra **a sequência de criação** do projeto — na ordem em que as coisas foram feitas, do zero até o estado atual — descrevendo **o que** foi feito e **por que** cada decisão foi tomada. Não é um manual de "como acessar/rodar o projeto" ainda, e sim o histórico da sua construção.

---

## 1. Stack de tecnologias

O projeto está sendo arquitetado em **Node.js**, utilizando o framework de roteamento e requisições **Express** e **Typescript** como linguagem principal.

| Camada | Tecnologia |
|---|---|
| Runtime | Node.js |
| Framework HTTP | Express |
| ORM | Prisma |
| Banco de dados | PostgreSQL |

---

## 2. Pré-requisitos

Antes de qualquer coisa, é preciso ter instalado na máquina:

- **Git**
- **Node.js, pelo menos na versão 18** (que já traz o `npm` junto)
- **PostgreSQL** rodando localmente (ou uma instância acessível)

---

## 3. Passo a passo da configuração

### 3.1. Instalar o Git e criar o diretório do projeto

É necessário, para que o projeto possa ser versionado e atualizado no Github, instalar o gerenciador de comandos Git para Windows: https://git-scm.com/install/windows
Após executar todos os passos e concluir, cheque através de:

```bash
git -v
```
para garantir que está funcionando.

### 3.2. Instalar o Node.js como ambiente, Express e Prisma através do NPM (Gerenciador de pacotes Node)

Por meio do link oficial do Node.js, efetue o download em: https://nodejs.org/pt-br/download com, pelo menos, a versão 18 ou acima (necessária para o Express) na imagem abaixo, clicando no **Instalador Windows**.

![alt text](image-1.png)

Siga as opções recomendadas, mas garanta que o ambiente estará no PATH das variáveis de ambiente, pois é necessário para que os comandos funcionem como o esperado. Use os comandos a seguir para garantir que a instalação ocorreu corretamente:

```bash
node -v 
npm -v
```

### 3.3. Estrutura de pastas e configuração do ambiente no projeto (Dependências instaladas)

Após baixar essas duas funcionalidades importantes para nosso desenvolvimento, podemos agora criar o caminho onde morará nosso projeto para inicializarmos; no meu caso (Alexandre), o projeto está no caminho "ProjetosDev/Back-end/Node/ArquipChat", mas certifique-se de criar a pasta do projeto e ajustar para o seu caminho.
No terminal, com o comando CD (change directory), cole o seu caminho referido:

```bash
user> cd /ProjetosDev/Back-end/Node/ArquipChat/
```
Quando você entrar no caminho em que o projeto vai ser desenvolvido, utilize o comando "code ." para abrir a pasta dentro do Vscode.

```bash
/ProjetosDev/Back-end/Node/ArquipChat> code .
```
O ArquipChat é organizado como um **monorepo**: backend, frontend, banco e documentação convivem no mesmo repositório, mas em pastas separadas.

> [!TIP]
> Crie a arquitetura descrita a seguir dentro do Vscode para que possamos prosseguir com as instalações corretamente.

```text
arquipchat/
├── backend/          # projeto npm (Node + Express + Prisma)
├── database/         # schema e migrations do Prisma
├── docs/             # documentação
├── frontend/         # HTML/CSS/JS + Bootstrap 5
├── .env.example
```

### Estrutura interna do `backend/`

```text
backend/
├── config/           # configurações (ex.: conexão, constantes)
├── controllers/      # lógica de resposta às rotas
├── middlewares/      # autenticação, tratamento de erros, etc.
├── models/           # abstrações de acesso a dados (candidato a sumir baseado na convenção do ORM)
├── routes/           # definição dos endpoints
├── server/
│   ├── app.js        # cria e EXPORTA o app Express (sem subir servidor)
│   └── server.js     # importa o app e chama app.listen()
├── services/         # regras de negócio
├── sockets/          # lógica do Socket.IO
```

> [!IMPORTANT]
> O `app.js` apenas *monta* o Express (middlewares, rotas) e o exporta. O `server.js` é quem efetivamente *sobe* o servidor com `app.listen()`. Essa separação facilita testes (você pode importar o `app` sem abrir uma porta) e deixa clara a diferença entre "configurar a aplicação" e "executar o servidor".

---

Como nossa convenção nos instrui a deixar toda a lógica do sistema numa pasta chamada "backend", podemos fazer a criação dela com o comando mkdir, dentro do caminho atual, caso não tenha criado direto pelo Vscode ou explorador de arquivos:

```bash
/ProjetosDev/Back-end/Node/ArquipChat/> mkdir backend
```
e dentro dela começaremos a criação da aplicação com alguns comandos; deixarei o que cada um significa para facilitar o entendimento da sequência.

```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npm init -y
```

> (cria o package.json que guardará nossas dependências de produção e desenvolvimento);

```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npm install @types/node --save-dev
```

> (instala um pacote de variáveis globais do Node, nas dependências de desenvolvimento com --save-dev, como um 'dicionário' de termos reconhecidos por ele, evitando erros de leitura no editor de código);

> [!NOTE]
> É possível encurtar o comando --save-dev com -D ; ele faz exatamente a mesma coisa, salvando nas dependência de desenvolvimento, caso deseje substituir nas próximas.
```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npm install express @prisma/client
```

> (instala, através do gerenciador de pacotes, as depêndencias do Express 'framework de requisições HTTP' e do Prisma client 'Tradutor que importa o código para o banco durante o tempo de execução');

```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npm install prisma nodemon --save-dev
```

> (instala, os scripts de leitura e geração das migrates 'tabelas versionadas', e o nodemon permite a visualizção em tempo real nas mudanças enquanto o servidor está ativo);

```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npm install dotenv --save-dev
```

> (instala, nas dependências de desenvolvimento, um pacote que busca todos os arquivos .env dentro do projeto, o que facilita na busca de credênciais; note que precisa ser configurado no futuro);

```bash
/ProjetosDev/Back-end/Node/ArquipChat/backend> npx prisma init --datasource-provider postgresql
```

> (cria o schema.prisma, o config do Prisma e define o provider 'banco');

Após esses comandos, alguns arquivos sofrerão algumas alterações para testarmos se o servidor está rodando e, também, para facilitar os comandos que usaremos daqui para frente. Altere, ou crie, respectivamente aos seguintes arquivos (App.js, Server.js, Package.json):

#### `App.js`

```js
import express from 'express';

const app = express();

app.use(express.json());

app.get('/', (req, res) => {
  res.json({ mensagem: 'ArquipChat API no ar' });
});

export default app;
```

#### `Server.js`

```js
import app from './app.js';

const PORT = process.env.PORT || 8001;

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
```

> [!TIP]
> Package.json - Substitua toda a parte acima das dependências de desenvolvedor por esse bloco

```json
{
  "name": "ArquipChat",
  "version": "1.0.0",
  "main": "server/server.js",
  "type": "module",
  "scripts": {
    "dev": "nodemon server/server.js",
    "start": "node server/server.js",
    "test": "echo \"Error: no test specified\" && exit 1",
    "prisma:status": "prisma migrate status",
    "prisma:migrate": "prisma migrate dev",
    "prisma:generate": "prisma generate",
    "prisma:studio": "prisma studio"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "description": "",
```

## 4. Inicializar o versionamento e vincular o repositório remoto (Git)

Logo no início — antes de a branch `main` ter qualquer estrutura — o projeto local foi conectado ao repositório remoto. Como a `main` ainda estava vazia, **não havia o que clonar**, então **não se usou `git clone nome-do-rep`**. Em vez disso, o versionamento foi inicializado localmente e o remoto foi vinculado manualmente com `git remote add origin`, siga a ordem dentro do terminal do Vscode:

```bash
git init
```

> (inicia o repositório)

```bash
git remote add origin <URL-do-repositorio>
```

> (vincula o origin remoto/main ao repositório)

```bash
git branch -M main
```

> (renomeia a branch principal como 'main')

```bash
git switch -c nome-branch
```

> (cria e entra na branch onde você irá desenvolver)

```bash
git add .
```

> (adiciona suas alterações)

```bash
git commit -m "mensagem do commit de inicialização"
```

> (commita e descreve suas alterações adicionadas)

```bash
git push origin nome-branch
```

> (cria o push remoto; a partir daí, a abertura do pull request ocorre no Github)

> [!NOTE]
> note que "nome-branch" possivelmente será substituído por "desenvolvimento" onde os PRs serão direcionados, dadas as regras de conduta. Além disso, lembre-se que o Github não sobe pastas vazias, já que ele se baseia nos arquivos, portanto, pastas vazias sequer aparecerão; se quiser, você pode colocar arquivos md's apenas como placeholders para preservar a estrutura para o main.

> A estrutura final das pastas ficou mais ou menos assim:

![alt text](image-2.png)

---

## 5. `prisma.config.ts`

O Prisma 7 introduziu o arquivo `prisma.config.ts`. Ele é usado aqui para dois papéis:

1. **Resolução do caminho do schema** — como o schema não está no local padrão, é preciso apontar o Prisma para `database/prisma/schema.prisma`.
2. **Carregamento do dotenv** — garantir que as variáveis de ambiente (`.env`) sejam lidas.

> [!TIP]
> prisma.config.ts - Substitua por esse bloco; se lembre de mover os arquivos para os caminhos corretos da nossa estrutura e, caso não tenha o autosave ligado, salve as alterações após colar esse bloco (é o último):

```ts
import dotenv from "dotenv";
dotenv.config({ path: "../.env" });

import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "../database/prisma/schema.prisma",
  migrations: {
    path: "../database/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
```

### 5.2. Scripts npm que encapsulam o Prisma

Para não ter que digitar os caminhos e flags toda vez, foram criados scripts customizados no `package.json`:

| Script | O que faz |
|---|---|
| `prisma:status` | verifica o estado das migrations |
| `prisma:migrate` | aplica/gera migrations |
| `prisma:generate` | gera o Prisma Client |
| `prisma:studio` | abre o Prisma Studio (GUI do banco) |

Rodam com `npm run prisma:status`, `npm run prisma:migrate`, etc.

---

### 5.3. Variáveis de ambiente e Gitignore

As variáveis ficam em `.env`, e um `.env.example` (versionado) serve de modelo para o time; é importante citar que alguns dos arquivos, criados pelos comandos citados anteriormente, nascerão em locais distintos da convenção da nossa arquitetura e, portanto, será necessário mover algumas pastas para os caminhos requeridos, por exemplo:

> [!TIP]
>mova a pasta "prisma" com o schema.prisma para dentro da pasta "database";
>mova o .env gerado pelo npx init prisma e coloque, junto do .gitignore, dentro da pasta raiz do nosso projeto.

> [!WARNING]
> Copie o código de exemplo nos dois arquivos (.env.example e .env), mas substitua as credenciais apenas no `.env` (que não será versionado e alimentará a conexão).

Exemplo de `.env.example`:

```env
# Conexão com o PostgreSQL
DATABASE_URL="postgresql://USUARIO:SENHA@localhost:5432/nomebanco?schema=public"
```

> [!IMPORTANT]
> **Confirmada:** a conexão com o PostgreSQL foi testada e está funcionando, testada pelo comando:

```bash
npm run prisma:status
```

**linhas que devem estar dentro do `.gitignore` e não serão versionadas:**

> [!WARNING]
> `backend/node_modules/` (carrega as dependências do node; desnecessário no versionamento)
>
> `backend/generated/` (client gerado pelo Prisma, gerado automaticamente, desnecessário no versionamento)
>
> `.env` (carrega variáveis e dados importantes. **NÃO** deve ser versionado)

---

## 6. Modelagem do banco de dados

O schema tem **sete tabelas**: `usuarios`, `nucleos`, `servidores`, `nucleo_servidor`, `tickets`, `mensagens`, `respostas_rapidas`.

### Decisões de design (e o porquê)

**`TIMESTAMPTZ`.**
O PostgreSQL armazena `TIMESTAMPTZ` sempre em UTC e converte na leitura conforme o fuso.

**Índices explícitos nas colunas de chave estrangeira.**
O PostgreSQL **não** cria índices automaticamente para colunas de FK (diferente do que muita gente supõe). Como fazemos joins e filtros por essas colunas, os índices foram adicionados manualmente para não degradar a performance.

**`tickets.user_id` é `NOT NULL`.**
Um ticket sempre pertence a um usuário. Usuários anônimos que solicitam atendimento humano viram entradas registradas na tabela `usuarios` — ou seja, não existe ticket "sem dono".

**`tickets.nucleo_id` é `NOT NULL`.**
Um ticket só passa a existir **após a triagem**. Consequência importante: conversas que ficam apenas no bot (sem escalar para um núcleo) **não são armazenadas** como ticket.

**Estratégias de `ON DELETE`.**
- `RESTRICT` para tickets — impede apagar algo de que um ticket dependa.
- `SET NULL` para reatribuição de servidor — se um servidor sai, o vínculo é anulado em vez de apagar o registro.

---