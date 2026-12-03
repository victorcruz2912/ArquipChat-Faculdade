ArquipChat
Sistema de Atendimento Inteligente
Objetivo
Desenvolver uma plataforma de atendimento para os portais institucionais, permitindo que os usuários sejam inicialmente atendidos por um chatbot e, quando necessário, encaminhados para atendimento humano de forma organizada e segmentada por setor.

Objetivos do Projeto
Desenvolver um sistema escalável e de fácil manutenção.
Aplicar boas práticas de engenharia de software.
Trabalhar em equipe utilizando Git e GitHub.
Produzir documentação durante todo o desenvolvimento.
Aprender conceitos de arquitetura, APIs, banco de dados, autenticação e comunicação em tempo real.
Tecnologias
Camada	Tecnologia
Backend	Node.js(v24.9.0) + Express
ORM	Prisma (ou pg puro, conforme a necessidade)
Banco de Dados	PostgreSQL
Autenticação	JWT (jsonwebtoken)
Comunicação em Tempo Real	Socket.IO (nativo do backend)
IA	Serviço desacoplado (Node.js), integração futura com LLM
Frontend — Widget do Chat	HTML5 + CSS3 + JavaScript + Bootstrap 5
Frontend — Painel do Atendente	HTML5 + CSS3 + JavaScript + Bootstrap 5
Containerização (opcional)	Docker + Docker Compose
Versionamento	Git + GitHub
Documentação	Markdown
Observação: Optou-se por um backend em Express puro (sem framework estrutural como NestJS) e por manter HTML/CSS/JS puro também no painel do atendente, priorizando simplicidade e aprendizado dos fundamentos. Em contrapartida, a organização do projeto passa a depender de convenções definidas pela própria equipe — ver seção "Organização do Projeto" abaixo.

Arquitetura Geral
Usuário

↓

Widget do Chat (HTML/CSS/JS)

↓

Backend (Node.js + Express)
        │
        ├── API REST (autenticação, histórico, setores)
        │
        └── Socket.IO (comunicação em tempo real)

↓

Chatbot
        │
        ├── Resolve o problema
        │
        └── Encaminha ao atendimento humano

↓

Painel do Atendente (HTML/CSS/JS)

↓

Banco de Dados (PostgreSQL via Prisma)

↓

Histórico / Auditoria
Organização do Projeto
Como o backend não utiliza um framework estrutural (como NestJS ou Laravel), a organização de pastas abaixo é uma convenção obrigatória da equipe — sem ela, o risco de o código virar bagunça conforme mais pessoas contribuem é alto.

backend/
  src/
    routes/         # definição das rotas (endpoints da API)
    controllers/     # recebe a requisição, chama o service, devolve a resposta
    services/        # regras de negócio (lógica do chatbot, fila, setores, etc.)
    models/           # acesso a dados (Prisma ou queries)
    middlewares/     # autenticação (JWT), validação, tratamento de erro
    sockets/          # lógica do Socket.IO (eventos de tempo real)
    config/          # configuração de banco, variáveis de ambiente
  server.js           # ponto de entrada da aplicação

frontend-widget/
  index.html
  css/
  js/

frontend-atendente/
  index.html
  css/
  js/

database/
  migrations/
  seeds/

docs/
Regra de ouro: um controller nunca deve conter lógica de negócio diretamente — ele apenas recebe a requisição e delega para o service correspondente. Isso mantém o código testável e organizado mesmo sem um framework impondo essa separação automaticamente.

Fluxo de Atendimento
O usuário acessa o chat.

O chatbot realiza a triagem inicial.

Caso encontre uma solução, responde automaticamente.

Caso não consiga resolver:

solicita a identificação do usuário;
verifica a disponibilidade de atendentes;
encaminha para a fila de atendimento.
Caso não existam atendentes disponíveis:

registra a solicitação;
envia a mensagem para atendimento posterior.
