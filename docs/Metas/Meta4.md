# Meta 4 — Autenticação (JWT) — ArquipChat
 
---
 
## 1. Conceito — por que JWT?
 
O HTTP é **sem memória** (*stateless*): cada requisição é isolada, e o servidor "esquece" quem você é entre uma e outra. Para o usuário não precisar reenviar e-mail e senha a cada clique, alguém precisa **carregar uma prova de identidade** em cada requisição. Duas abordagens comuns:
 
- **Sessão:** o servidor guarda os dados e devolve um número; a cada volta, consulta essa numeração. Exige o servidor manter **estado**.
- **Token / JWT:* o servidor emite um "crachá" com a identidade escrita nele, preso com uma assinatura à prova de falsificação. A cada porta, o segurança lê o crachá e valida a entrada.
 
O ArquipChat usa **JWT** porquê o frontend é **desacoplado** (widget e painel consumindo a API), sendo assim, por enquanto a identidade temporária, lida durante a sessão, é o suficiente, mas sofrerá alterações com o token duplo.
 
**Contexto de mercado:** o padrão robusto é **access token + refresh token** — um crachá curto para o dia a dia e um "passe de renovação" revogável guardado no banco. O ArquipChat começa com o **access token curto**, estruturado para o refresh encaixar depois sem reescrita.
 
---
 
## 2. Instalação e o módulo de token
 
```bash
npm install jsonwebtoken
npm install -D @types/jsonwebtoken
```
 
O `JWT_SECRET` (chave de assinatura) é gerado aleatório e forte e colocado no `.env` (nunca versionado):
 
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```
 
O módulo `config/jwt.ts` centraliza tudo que conhece o segredo — reutilizado tanto para **assinar** (no login) quanto para **verificar** (no middleware):
 
- `PayloadToken` — a forma do conteúdo do crachá: `{ sub: number, nivel: string }`.
- `gerarTokenAcesso(payload)` — assina um token com **expiração curta** (15 min).
- `verificarToken(token)` — confere a assinatura e devolve o payload (ou lança erro).
 
> [!NOTE]
> Isolar a **emissão** do token aqui é o que deixa o refresh token (futuro) plugar sem tocar no login, e permite que integrações de identidade externas reutilizem a mesma emissão após verificarem a pessoa por fora.
 
---
 
## 3. Login
 
Rota `POST /auth/login` (`AuthController.login`), pública. O fluxo:
 
1. Busca o usuário por e-mail.
2. Confere a senha com `bcrypt.compare` (a senha digitada contra o **hash** guardado — via de mão única, sem "descriptografar").
3. Checa o `statusConta` (conta `bloqueada` → 403).
4. Emite o token e devolve `{ token, usuario }` (sem a senha).
 
> [!IMPORTANT]
> **Anti-enumeração:** "e-mail não existe" e "senha errada" retornam a **mesma** mensagem genérica (`401 Credenciais inválidas`). Mensagens distintas permitiriam a um atacante descobrir quais e-mails estão cadastrados. A checagem de `statusConta` vem **depois** da senha, para "conta bloqueada" só ser revelado a quem já provou ser o dono.
 
---
 
## 4. Cadastro público
 
Rota `POST /auth/cadastro` (`AuthController.cadastrar`), pública — a porta de entrada do cidadão. Dois perfis, ambos `nivel = usuario`: **munícipe** (sem afiliação) e **servidor público** de outro órgão (com `afiliacao`, ex.: SMS).
 
> [!WARNING]
> **Blindagem contra *mass assignment*:** este é um endpoint público, então **não se confia em nada do corpo**. O `nivel` é **forçado** a `'usuario'` no controller, e o schema de validação (Zod) **descarta** qualquer campo fora do previsto. Assim, um corpo malicioso com `"nivel": "admin"` é neutralizado em duas camadas — o campo é descartado **e** sobrescrito.
 
O nome é validado (mínimo de letras, sem números/símbolos, permitindo acentos, hífen e apóstrofo do português). A verificação de e-mail e a proteção contra abuso do endpoint são endurecimentos previstos.
 
---
 
## 5. Autenticação e autorização (os middlewares)
 
### Autenticação — `middlewares/Autenticar.ts`
 
O "porteiro" das rotas protegidas: lê o cabeçalho `Authorization: Bearer <token>`, chama `verificarToken`, e anexa a identidade em `req.usuario`. Sem token válido → **401**. O tipo do Express é estendido (`declare global`) para conhecer o `req.usuario`.
 
### Autorização — dois tipos
 
O sistema tem **dois níveis de sofisticação** de autorização, e a distinção é conceitualmente importante:
 
- **Tipo 1 — por nível (`middlewares/Autorizar.ts`):** o `nivel` está **dentro do token**, então a checagem é **instantânea** (sem banco). `autorizar('servidor', 'admin')` responde "seu cargo está na lista?". É *role-based*.
- **Tipo 2 — por relação/contexto (`ExigirChefeDoNucleo` e checagens nos controllers):** responde perguntas como "você é chefe **deste** núcleo?" ou "você é o **dono** deste ticket?" — que dependem de uma **consulta ao banco** e do recurso específico. É autorização por relação (dono/responsável/chefe).
 
A ponte do Tipo 2: o token traz o `sub` (id do **usuário**); para checar papéis de servidor, encontra-se o `Servidor` correspondente (relação 1:1 por `usuarioId`) e consulta-se a tabela `nucleo_servidor`.
 
---
 
## 6. Integração com o tempo real (Socket.IO)
 
A autenticação atravessa do HTTP para o WebSocket. A conexão do socket é autenticada **uma vez, no handshake**, via `io.use(...)`: o cliente envia o token em `io(url, { auth: { token } })`, o servidor verifica e anexa a identidade em `socket.data.usuario`; token ausente/inválido → conexão **recusada**.
 
> [!NOTE]
> Isto eliminou o "andaime" anterior em que o cliente informava quem era o remetente. Agora o `usuarioId` e o `tipoRemetente` da mensagem são **derivados do token** no servidor — impossível se passar por outra pessoa.
 
---
 
## 7. Integração visual (login e cadastro)
 
As telas do frontend passaram a consumir a API: `login.js` chama `POST /auth/login`; `cadastro.js` chama `POST /auth/cadastro` (com o seletor de órgão para servidor público). O token é guardado no cliente e enviado nas requisições seguintes.
 
> [!NOTE]
> **CORS:** o Express passou a usar o middleware `cors` para o navegador aceitar as respostas da API vindas da origem do frontend (origens diferentes em desenvolvimento).
 
---
 
## 8. Endurecimento de segurança planejado:
 
A base de autenticação é funcional até então; os itens abaixo são **melhorias previstas**, a maioria concentrada na **Meta 9 (LGPD/Segurança)**. São decisões de arquitetura:
 
- **Refresh token** — adicionar o token de renovação revogável (guardado no banco), recuperando o poder de "deslogar de todos os dispositivos".
- **Armazenamento do token no cliente** — evoluir para **cookie `httpOnly`** (com tratamento de CSRF), mais resistente que o armazenamento acessível por script.
- **CORS restrito** — trocar a liberação ampla de desenvolvimento pela lista das origens reais em produção.
- **Verificação de e-mail** no cadastro e **limitação de taxa** (*rate limiting*) no endpoint público.
- **Identidade institucional** — integração futura com **Active Directory (via PRODAM)** e, depois, **gov.br (OAuth/OIDC)**; a emissão de token do já está isolada para receber esses provedores.
 
---
 
## 9. Como cada etapa foi validada
 
- **Token:** geração e verificação de um token válido; token adulterado é **rejeitado** pela assinatura.
- **Login:** credenciais corretas → 200 com token; e-mail inexistente e senha errada → **mesmo** 401 genérico; conta bloqueada → 403.
- **Cadastro:** munícipe e servidor público criados como `nivel usuario`; corpo com `nivel: admin` injetado → nasce **usuario** (blindagem).
- **Middleware:** rota protegida sem token → 401; com token válido → identidade em `req.usuario`.
- **Autorização:** Tipo 1 (cidadão barrado em rota de servidor → 403); Tipo 2 (chefe age no próprio núcleo → ok; em núcleo alheio → 403).
- **Socket:** conexão sem token → recusada; com token → remetente real derivado do token.
- **Telas:** cadastrar → auto-login → conversar, ponta a ponta pela interface.
 
-----