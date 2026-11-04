# Meta 3 — Tempo Real (Socket.IO) — ArquipChat

> [!NOTE]
> Este documento registra a **Meta 3 — Tempo Real**: a integração do **Socket.IO** para que as mensagens apareçam automaticamente, a organização por **salas** (uma por ticket), a **persistência** das mensagens no banco e o carregamento do **histórico** por HTTP.
>
> Mesmo espírito das metas anteriores: **o quê** foi feito e **porquê**, com comandos e mudanças de arquivos importantes.

---

## 1. Conceito — por que Socket.IO?

O HTTP funciona por **pergunta e resposta**, sempre iniciado pelo cliente: ele pergunta, o servidor responde, a conexão fecha. O servidor **não consegue** avisar o cliente por conta própria depois. Para um chat, isso é um problema: quando um cidadão manda uma mensagem, o atendente precisa vê-la **sem** ficar perguntando "chegou algo?" o tempo todo (o chamado *polling*, que desperdiça e atrasa).

O **WebSocket** resolve isso: abre um **canal permanente e bidirecional** entre cliente e servidor — os dois podem falar a qualquer momento. Analogia: HTTP é uma **carta** (cada troca é um envelope novo); WebSocket é uma **ligação telefônica** (a linha fica aberta).

O **Socket.IO** é a biblioteca que embrulha o WebSocket e entrega pronto: reconexão automática, *fallback* quando a rede bloqueia WebSocket, **salas** (rooms) e **eventos nomeados**.

> [!IMPORTANT]
> O Socket.IO **não substitui** o Express. Os dois convivem no **mesmo servidor**: o HTTP/Express continua servindo as ações "pergunta-resposta" (CRUDs, histórico), e o Socket.IO cuida do que é contínuo e empurrado (mensagens em tempo real). Um servidor, dois tipos de tráfego.

---

## 2. Instalação e integração ao servidor

### Instalação

```bash
npm install socket.io
```

> [!NOTE]
> Se for utilizar git clone, não é necessário instalar. O Socket.IO é escrito em TypeScript e **já traz os tipos embutidos** — não precisa de `@types/socket.io`.

### Grudar no servidor HTTP — `server/server.ts`

A decisão anterior de separar `app.ts` (a aplicação Express) de `server.ts` (quem liga o servidor) pagou dividendo aqui. Antes, o `app.listen(...)` criava o servidor HTTP escondido. Agora ele é **criado explicitamente** para ser compartilhado entre Express e Socket.IO:

```ts
const httpServer = createServer(app);   // servidor HTTP "cru", embrulhando o Express
configurarSocket(httpServer);           // gruda o Socket.IO no MESMO servidor
httpServer.listen(PORT, ...);           // agora é httpServer.listen, não app.listen
```

### A lógica do socket — `sockets/SocketServer.ts`

Um módulo `configurarSocket(httpServer)` cria a instância `io` (com CORS liberado em desenvolvimento) e registra os eventos de conexão:

- **`io.on('connection', socket => ...)`** — dispara a cada novo cliente que abre o canal. O `socket` representa **aquela** conexão; `socket.id` é seu identificador único.
- **`socket.on('disconnect', ...)`** — dispara quando aquele cliente cai; cheque as linhas de código para melhor compreensão.

> [!WARNING]
> O `cors: { origin: '*' }` libera qualquer origem — aceitável em **desenvolvimento** (o widget/painel rodam em outra porta). Em **produção**, isso deve virar a lista dos portais reais, senão qualquer site poderia abrir uma conexão.

---

## 3. Eventos e salas

### Eventos nomeados (emit / on)

O Socket.IO conversa por **eventos com nome**: `socket.emit('nome', dados)` **envia**; `socket.on('nome', cb)` **escuta**. Um primeiro handler de "eco" (cliente envia → servidor devolve) foi usado como passo de aprendizado e depois substituído pelas salas.

### Salas (rooms) — uma por ticket

Uma **sala** é apenas um rótulo de texto que agrupa conexões — nativa do Socket.IO, mas "burra" (não conhece o banco). A ponte com o domínio é a **convenção de nome**: `ticket-<id>`.

- **`socket.join('ticket-1')`** — coloca a conexão no grupo.
- **`io.to('ticket-1').emit(...)`** — envia para **todos** naquele grupo (e só eles).
- **`socket.leave('ticket-1')`** — remove a conexão do grupo.

> [!NOTE]
> `io.to(sala)` inclui quem enviou; `socket.to(sala)` envia para todos **menos** quem enviou. A escolha entre os dois é de UX (evitar "duplicar" a própria mensagem na tela) e será decidida ao ligar na interface real.

O **isolamento** foi validado: dois clientes na sala do ticket 42 recebem a mensagem; um cliente na sala do ticket 99 **não** recebe. Esse isolamento é a garantia de privacidade entre atendimentos.

---

## 4. Persistência das mensagens

### Andaime: um ticket de teste (na seed)

Uma mensagem **pertence a um ticket** (`mensagens.ticketId` é FK obrigatória). Para ter uma sala real (`ticket-<id>`) e testar, a seed passou a criar um "Cidadão de Teste" (`nivel = usuario`) e um ticket cru, de forma idempotente. É **andaime descartável** (marcado como `TEMPORÁRIO`): o fluxo real de criação de tickets vem com a triagem.

### O fluxo: salvar → emitir

Ao receber uma mensagem, o handler faz **nesta ordem**:

```ts
// 1) SALVA na tabela mensagens (memória permanente)
const mensagem = await prisma.mensagem.create({ data: { ticketId, conteudo, tipoRemetente, usuarioId } });
// 2) SÓ ENTÃO emite para a sala (megafone)
io.to(`ticket-${ticketId}`).emit('nova_mensagem', mensagem);
```

> [!IMPORTANT]
> A ordem é essencial: **salva primeiro, avisa depois**. Se emitisse antes de salvar e a gravação falhasse, os clientes veriam uma mensagem "fantasma" que não existe no banco. E emite-se o **objeto retornado pelo Prisma** (com `id` e `criadoEm` reais).

### Tratamento de falha

O `create` é envolvido em `try/catch`. Se falhar (FK inválida, conteúdo vazio), **nada** é emitido para a sala — apenas quem enviou recebe um evento `erro_mensagem`. A conversa nunca é poluída por falhas.

> [!NOTE]
> **Costura do remetente (TEMPORÁRIO):** enquanto não há autenticação, o cliente envia `tipoRemetente` (e opcionalmente `usuarioId`) no payload. Quando a autenticação existir, o **servidor** derivará isso do token — e o restante do código (salvar, emitir) não muda, pois só lê esses campos.

---

## 5. Histórico via HTTP

O tempo real entrega as mensagens **novas**; o histórico (as que já existiam) é buscado por **HTTP**. Ao abrir um ticket, o frontend faz as duas coisas em paralelo: um `GET` para encher a tela e entra na sala do Socket para receber as novas.

### A rota

`GET /tickets/:ticketId/mensagens` — implementada em `MensagemController.listarMensagensDoTicket` e registrada no `MensagemRoutes.ts`.

> [!NOTE]
> Decisão de organização: as rotas de mensagem vivem no próprio `MensagemRoutes.ts` (para não inchar o `TicketRoutes`), mas registradas sob o prefixo **`/tickets`** no `app.ts` — assim a URL fica REST-idiomática (`/tickets/1/mensagens`) sem duplicar "mensagens". O Express permite dois arquivos de rotas sob o mesmo prefixo.

A query é direta: `findMany({ where: { ticketId }, orderBy: { criadoEm: 'asc' } })` — cronológico, das mais antigas para as mais novas. Antes, verifica-se se o ticket existe (404 se não), para distinguir "ticket vazio" de "ticket inexistente".

### Base mínima do Ticket

Para o `app.ts` importar sem erro, foram criados um `TicketController` e um `TicketRoutes` **mínimos** (só leitura: `listarTickets`, `buscarTicket`). O CRUD completo do ticket (criação via triagem, `assumir`, `encerrar`, regras [A1–A7]) é escopo **adiado de propósito** para a Meta 4/5.

---

## 6. Decisões e pendências (para próximas metas)

- **CORS restrito** (Meta 8): trocar `origin: '*'` pela lista dos portais reais.
- **Validação de acesso à sala/mensagem** (depende de autenticação): hoje qualquer cliente entra em qualquer `ticket-<id>` e envia. Validar "esta pessoa é dona/atendente deste ticket?" exige saber quem é a pessoa — ou seja, autenticação.
- **Remetente real** (depende de autenticação): substituir o stub pelo usuário do token.
- **`socket.leave`**: sair da sala quando o atendente fecha o ticket.
- **Regra do "chat congelado"**: mensagens só quando o status do ticket permitir (lógica de negócio da Meta 4/5).
- **`io.to` × `socket.to`** e **confirmação de leitura** (`vistoEm`): refinamentos de UX.

---

## 7. Como cada etapa foi validada

- **Conexão:** logs `🔌 conectado` / `❌ desconectado` no terminal ao abrir/fechar um HTML de teste (o Socket.IO serve a biblioteca-cliente automaticamente em `/socket.io/socket.io.js`).
- **Eco:** o cliente emite e recebe a resposta de volta (ida e volta pelo canal).
- **Salas:** três abas — duas no ticket 42 recebem; a do ticket 99 fica de fora (isolamento).
- **Persistência:** enviar mensagem → conferir no **Prisma Studio** que ela está na tabela `mensagens`, ligada ao `ticketId`; fechar e reabrir o Studio para confirmar que sobreviveu.
- **Histórico:** abrir `http://localhost:3000/tickets/1/mensagens` no navegador e ver o array de mensagens em ordem; `.../tickets/9999/mensagens` retorna 404.

---
