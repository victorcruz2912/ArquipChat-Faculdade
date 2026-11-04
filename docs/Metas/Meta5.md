# Meta 5 — Chat Básico, Fila e Disponibilidade — ArquipChat
 
---
 
## 1. Visão geral — a fusão assíncrona e síncrona:
 
O ArquipChat funde dois mundos que hoje vivem separados na gestão:
- **Assíncrono (estilo GLPI, utilizado no suporte):** o registro formal do atendimento — respostas trocadas como e-mail e auditáveis. É o **tronco**: todo ticket usa.
- **Tempo real (estilo LiveHelper, também usado no suporte):** a conversa ao vivo, **opcional**, é acionada sob demanda dentro de um ticket. É o **galho**: só quando necessário.
 
A distinção é sustentada por um campo `canal` na mensagem (`assincrono` / `tempo_real`), decidido na modelagem.
 
---
 
## 2. O modelo de dados que sustenta a meta:
 
Peças de schema centrais (todas já existentes ou adicionadas nesta meta):
 
- **`Assunto`** — carrega o **núcleo-destino** (`nucleoId?`) e a **prioridade padrão** (`prioridadePadrao`). Na criação, o ticket **herda** os dois. Evita que o cliente escolha núcleo/prioridade arbitrários.
- **`Ticket`** — o estado vive no enum `StatusTicket` (`em_analise`, `aberto`, `em_atendimento`, `respondido`, `pendente`, `encerrado`). A relação status × `servidorId` é a regra [A2, registrada no schema.prisma]: só há `servidorId` a partir de `em_atendimento`.
- **`Mensagem`** — ganhou `canal` (`assincrono`/`tempo_real`) e usa `vistoEm` (o "visto" do destinatário).
- **`TicketObservador`** — tabela de ligação (vários observadores por ticket): terceiros que **veem** o ticket e as respostas assíncronas, mas **não** respondem nem entram no tempo real.
- **`Servidor.disponibilidade`** — enum `Disponibilidade` (`disponivel`/`ocupado`/`ausente`), nasce `ausente`.
 
---
 
## 3. Criação de ticket
 
Rota `POST /tickets` (autenticado). O cliente envia **só** `{ titulo, assuntoId, descricao }`.
 
> [!IMPORTANT]
> **Blindagem por derivação:** o `usuarioId` vem do **token**; o `nucleoId` e a `prioridade` são **derivados do assunto** no servidor (o cliente não os envia). O `status` inicial também é derivado: **com** núcleo → `aberto` (entra na fila do núcleo); **sem** núcleo → `em_analise` (fila de análise, aguardando triagem). Isso impede um cliente de forjar prioridade "urgente" ou se passar por outro usuário.
 
O **título** é validado (mín. 3 caracteres, precisa conter letra) — nada de "..." ou "123" como título.
 
---
 
## 4. Listagens — o cidadão e o atendente veem coisas diferentes
 
Duas visões, com autorização distinta:
 
- **`GET /tickets/meus`** (autenticado) — os tickets que **o usuário logado abriu** (`where usuarioId = token`). Filtro opcional `?status=` (usado pelo "histórico"). Ordena do mais recente. **Cada um só vê os seus** — sem vazamento.
- **`GET /tickets/fila`** (servidor/admin) — os chamados **aguardando** (`status = aberto` e `servidorId = null`), filtro opcional `?nucleoId=`. Ordena por antiguidade (FIFO). Inclui **quem pediu** (nome/afiliação), pro atendente decidir antes de assumir.
 
---
 
## 5. Assumir — a corrida por um chamado
 
Rota `PATCH /tickets/:id/assumir` (servidor/admin). O servidor "puxa" um chamado da fila: vira `em_atendimento` com o `servidorId` dele.
 
> [!IMPORTANT]
> **Atomicidade (race condition):** se dois atendentes clicam no mesmo chamado ao mesmo tempo, o ingênuo ("lê, confere, atualiza") deixaria os dois assumirem. A solução é pôr a condição no **próprio update**: `updateMany where { id, status:'aberto', servidorId:null }`. O banco garante indivisibilidade — **só o primeiro** encontra o chamado disponível (`count=1`); o segundo acha `count=0` e recebe **409**. O banco arbitra a corrida.
 
---
 
## 6. A conversa assíncrona (o tronco)
 
O coração da meta. Uma **função central de permissões** — `permissoesDoTicket(usuario, ticketId)` → `{ podeVer, podeResponder, ehObservador }` — é a fonte única de "quem pode o quê", reusada por todos os endpoints da conversa.
 
**Responder** — `POST /tickets/:id/respostas` (autenticado, gate `podeResponder`):
 
> [!IMPORTANT]
> **Regra "assumir antes de conversar":** só aceita resposta se o ticket **já foi assumido** (`servidorId != null`) e não está encerrado. Isso bloqueia `em_analise` e `aberto` — antes de um servidor assumir, **ninguém** conversa (nem o cidadão). Assumir e responder são **passos separados**. A trava vive no **backend** (não só na tela), e é aplicada **tanto no HTTP quanto no Socket** — esconder o campo na interface não bastaria.
 
Ao responder, o status faz uma **"gangorra"**: servidor responde em `em_atendimento` → vira `respondido` (vez do usuário); usuário responde em `respondido` → volta a `em_atendimento` (vez do servidor). Só transiciona estados que já têm servidor.
 
**Ver as respostas** — `GET /tickets/:id/mensagens` (autenticado, gate `podeVer`):
- O **observador** vê só `canal = assincrono` (nunca o tempo real).
- **O "visto" é automático:** abrir a conversa marca como vistas as mensagens do **outro lado** (o dono marca as do servidor; o servidor marca as do usuário). Sem clique, sem endpoint manual — a marcação vive **dentro** do próprio GET ("abriu = viu"). O observador não afeta o visto.
 
---
 
## 7. Observadores
 
Terceiros que acompanham um ticket sem participar. `TicketObservadorController` com:
- **`POST /tickets/:id/observadores`** — adiciona (gate `podeResponder`: só quem cuida do ticket gerencia; bloqueia adicionar o próprio dono; `@@unique` impede duplicata → 409).
- **`GET /tickets/:id/observadores`** — lista (gate `podeVer`).
- **`DELETE /tickets/:id/observadores/:usuarioId`** — remove (gate `podeResponder`).
 
O observador entra na função de permissões como `{ podeVer: true, podeResponder: false, ehObservador: true }` — **vê o assíncrono, não responde, não entra no tempo real**.
 
---
 
## 8. Encerrar e disponibilidade
 
- **`PATCH /tickets/:id/encerrar`** (autenticado) — encerra. Quem pode: **dono OU servidor responsável OU admin** (autorização contextual, no controller). Bloqueia re-encerrar (409). Grava `encerradoEm` e `encerradoPor`.
- **`PATCH /servidores/:id/disponibilidade`** (servidor/admin) — muda o enum (`disponivel`/`ocupado`/`ausente`). Autorização: a **própria**, OU admin, OU **chefe de um núcleo do qual o alvo participa** (a interseção "núcleos onde sou chefe" ∩ "núcleos do alvo").
- **`GET /servidores/eu`** (autenticado) — devolve o perfil do servidor logado (id, disponibilidade, núcleos). O painel precisa dele porque o token só traz `sub`/`nivel`, não o `servidorId`.
 
---
 
## 9. A arquitetura de frontend (EJS)
 
Baseado em um trabalho anterior, utilizamos um "template manager" que nos ajudava a indexar parte do layout pré-definido das páginas e, também, aplicar os estilos e scripts necessários em cada arquivo (evitando carregar scripts obsoletos em páginas que não os usariam), portanto, a partir dessa meta, os arquivos .html passam a ser .ejs:
 
- **Layout manager:** um `layout.ejs` (a casca única do app — navbar, rodapé, scripts) e um `layout-publico.ejs` (mínimo, pras telas de entrada). O `express-ejs-layouts` embrulha cada página no layout certo (escolhido por rota).
- **Assets sob demanda + cache busting:** o `PaginasRoutes` mapeia cada rota → view + CSS/JS específicos; o `assetVersionado()` (paralelo do PHP) põe `?v=<mtime>` pra forçar o navegador a baixar arquivos atualizados.
- **Infraestrutura de cliente:** `auth.js` (guarda de rota centralizada: `protegerPagina`, `exigirNivel`, `sair`) e `api.js` (helper de fetch: anexa o token, trata o 401 → logout). Cada tela nova fica trivial — só chama `api.get(...)`.
- **Servido pelo Express:** o front e a API na **mesma origem** — caminhos relativos, sem CORS. (Preparado pra migrar a guarda ao servidor quando vier o cookie httpOnly, na Meta 9.)
 
---
 
## 10. As telas entregues
 
- **Login / Cadastro** (`layout-publico`) — cadastro com perfil (munícipe faz o fluxo real; servidor público é placeholder até o provisionamento por rede/AD). Login com **roteamento por papel**: cidadão → home do cidadão; servidor → painel.
- **Home do cidadão** — lista "meus tickets" (`GET /tickets/meus`), filtro por status, pesquisa local, e "novo atendimento" (`GET /assuntos` + `POST /tickets`).
- **Tela do ticket** — dados do ticket (`GET /tickets/:id`) + conversa assíncrona em blocos (`GET .../mensagens`, com visto automático) + responder (`POST .../respostas`). A caixa de resposta **aparece/some** conforme a regra: sem servidor (não assumido) ou encerrado → só aviso.
- **Painel do atendente** — disponibilidade (`GET /servidores/eu` + `PATCH .../disponibilidade`), fila (`GET /tickets/fila`) e assumir (`PATCH .../assumir`, com tratamento do 409 da corrida).
 
---
 
## 11. Mapa de endpoints (referência rápida)
 
| Método | Rota | Quem acessa | O que faz |
|---|---|---|---|
| GET | `/assuntos` | autenticado | lista assuntos (dropdown de criação) |
| POST | `/tickets` | autenticado | cria ticket (núcleo/prioridade derivados do assunto) |
| GET | `/tickets/meus` | autenticado | meus tickets (dono), `?status=` opcional |
| GET | `/tickets/fila` | servidor/admin | fila (aberto + sem servidor), `?nucleoId=` opcional |
| GET | `/tickets/:id` | dono/equipe/admin | dados de um ticket |
| PATCH | `/tickets/:id/assumir` | servidor/admin | assume (atômico; 409 na corrida) |
| PATCH | `/tickets/:id/encerrar` | dono/responsável/admin | encerra |
| GET | `/tickets/:id/mensagens` | podeVer | conversa (observador só assíncrono; marca visto) |
| POST | `/tickets/:id/respostas` | podeResponder | responde (só se assumido; gangorra de status) |
| GET | `/tickets/:id/observadores` | podeVer | lista observadores |
| POST | `/tickets/:id/observadores` | podeResponder | adiciona observador |
| DELETE | `/tickets/:id/observadores/:usuarioId` | podeResponder | remove observador |
| GET | `/servidores/eu` | autenticado | perfil do servidor logado |
| PATCH | `/servidores/:id/disponibilidade` | própria/chefe/admin | muda disponibilidade |
 
> [!IMPORTANT]
> **Ordem de rotas (Express):** as específicas vêm **antes** das paramétricas — `/tickets/meus` e `/tickets/fila` antes de `/tickets/:id`; `/servidores/eu` antes de `/servidores/:id`. Senão o Express lê "meus"/"eu" como um id.
 
---
 
## 12. Regras de negócio consolidadas nesta meta
 
- Núcleo e prioridade do ticket **derivam do assunto** (cliente não escolhe).
- `em_analise` (sem núcleo) = fila de análise, aguardando triagem (**Meta 6**); não aparece na fila do atendente.
- **Ninguém conversa antes de o ticket ser assumido** (`servidorId != null`) — trava no HTTP **e** no Socket.
- Assumir é **atômico** (o banco arbitra a corrida).
- Observador **vê o assíncrono, não responde, não vê o tempo real**.
- O "visto" é **automático** ao abrir a conversa (assíncrono); o tempo real terá o seu próprio, ao vivo.
 
---