# Meta 6 — Integração Frontend e Expansão dos Fluxos de Atendimento — ArquipChat

---

> [!IMPORTANT]
> **Preparação do ambiente — diferenças em relação à Meta 5**
>
> Esta meta acrescenta configurações e dependências necessárias às integrações realizadas após a Meta 5. Antes de executar a versão atualizada da aplicação:
>
> **1. Atualizar o `.env` da raiz do projeto** com três variáveis de configuração:
>
> ```dotenv
> HOST=0.0.0.0
> BASE_PATH=
> UPLOAD_DIR=database/storage/anexos
> ```
>
> - **`HOST`** — endereço em que o Express escuta conexões; `0.0.0.0` permite o acesso por IP na rede local. Em ambientes restritos ao próprio computador, pode ser usado `127.0.0.1`.
> - **`BASE_PATH`** — prefixo de publicação da aplicação; vazio no desenvolvimento pela raiz e `/dev/chat` quando servida nesse caminho pelo Nginx.
> - **`UPLOAD_DIR`** — diretório privado dos anexos, absoluto ou relativo à raiz do monorepo. O exemplo utiliza o caminho padrão do projeto.
>
> Essas configurações complementam `DATABASE_URL`, `JWT_SECRET` e as demais variáveis já existentes. O backend possui valores padrão para `HOST`, `BASE_PATH` e `UPLOAD_DIR`, mas registrá-las explicitamente facilita distinguir ambientes.
>
> **2. Preparar o storage privado**, com permissão de escrita para o processo Node.js:
>
> ```text
> database/
> └── storage/
>     └── anexos/
>         ├── tmp/
>         └── tickets/          # subdiretórios criados conforme os envios
> ```
>
> O código cria diretórios necessários durante os uploads; a preparação manual é útil principalmente na implantação. Essa área não é servida por `express.static`. O caminho `database/storage/` deve constar no `.gitignore` para impedir o versionamento de documentos enviados.
>
> **3. Instalar as dependências atualizadas**, na raiz do monorepo:
>
> ```bash
> npm install
> ```
>
> Entre os pacotes incorporados à implementação de anexos estão **`multer`**, **`file-type`** e **`@types/multer`**. A atualização do banco é feita pelas migrations desta meta, sem alterar manualmente as tabelas.

---

## 1. Visão geral — continuação da Meta 5

A Meta 5 estabeleceu a aplicação com EJS, autenticação, fila de tickets, assunção, mensagens assíncronas e estrutura inicial do atendimento em tempo real. A Meta 6 parte **dessa base já existente** para conectar funcionalidades adicionais do backend às interfaces, ampliar os fluxos de atendimento e consolidar a experiência de uso.

A integração compreende a remodelação visual dos painéis, a utilização de modelos administrativos antes pouco explorados pelas telas, notificações persistentes, referências externas, afastamentos, anexos e o aprimoramento da comunicação em tempo real. O objetivo não é substituir a arquitetura anterior, mas fazer as diferentes partes da aplicação operarem de maneira coordenada.

As regras continuam aplicadas no backend. O frontend apresenta estados, permissões e ações disponíveis, sem se tornar a fonte de autoridade do atendimento.

---

## 2. Comunicação com a API e compatibilidade entre ambientes

O frontend utiliza o helper **`frontend/javascript/helpers/api.js`** como ponto central das requisições HTTP. Além dos métodos convencionais (`get`, `post`, `put`, `patch` e `del`), a integração inclui:

- **`postForm`** — envio de formulários `multipart/form-data` com acompanhamento do progresso do upload.
- **`blob`** — obtenção de documentos protegidos por autenticação, sem expor o caminho físico do arquivo.
- **Tratamento de respostas e erros** — preservação do status HTTP e leitura defensiva de respostas que não estejam em JSON.

As rotas de dados utilizam o prefixo **`/api`**, separadas da navegação por páginas, evitando conflitos entre respostas HTML e JSON.

A publicação sob subcaminhos também foi contemplada:

| Ambiente | API | Socket.IO |
|---|---|---|
| Desenvolvimento local | `/api` | `/socket.io` |
| VM com Nginx | `/dev/chat/api` | `/dev/chat/socket.io` |

O backend usa `BASE_PATH`, `comBasePath()` e `SOCKET_PATH`; no navegador, `window.ARQUIP_CONFIG`, `window.arquipUrl()` e os helpers compartilhados evitam caminhos específicos de um ambiente em cada página. A conexão Socket.IO também é reutilizada, sem a criação de uma instância independente por tela.

---

## 3. Remodelação dos painéis e componentização

As interfaces passaram a seguir o **Arquip Design**, reunindo identidade visual institucional, tipografia Gilroy, hierarquia de informações e componentes consistentes entre as páginas.

A organização dos estilos distingue componentes compartilhados de ajustes específicos:

- **`listagem.css`** — cards de resumo, tabelas, indicadores de status, filtros, cards de núcleo e elementos reutilizados nos painéis.
- **Estilos de página** — regras próprias de disponibilidade, gestão e atendimento, sem reproduzir desnecessariamente componentes comuns.
- **Estilos de layout** — navegação lateral, estados de recolhimento e distribuição das áreas de conteúdo.

### 3.1. Home do cidadão e painel do atendente

As páginas apresentam um resumo navegável dos tickets, filtros por status e estágio do atendimento, busca e tabelas de leitura uniforme. A interface diferencia os estados da conversa, inclusive a alternância de quem deve responder.

O **painel do atendente** utiliza os dados relacionados aos seus núcleos, sua disponibilidade e a fila de chamados. A assunção e as alterações de ticket atualizam a apresentação conforme os retornos da API e os eventos recebidos.

### 3.2. Página do ticket

A página reúne informações da solicitação, ações contextuais, conversa formal e painel retrátil de **tempo real**. O conteúdo se adapta à abertura e ao fechamento do painel, preservando a distribuição de espaço entre as duas conversas.

A rolagem da conversa assíncrona tornou-se independente do restante da página. Ao consultar mensagens antigas, a posição de leitura é mantida; quando chegam mensagens fora da área visível, há um indicador de novas mensagens, sem deslocamento forçado para o fim.

A organização em componentes evita duplicar lógica e estilos nas páginas de atendimento e gestão.

---

## 4. Integração dos modelos de domínio complementares

Modelos que já existiam ou que foram ampliados passaram a participar diretamente dos fluxos da aplicação:

| Modelo | Utilização |
|---|---|
| `ReferenciaExterna` | Registro e apresentação de números de processos ou sistemas vinculados à solicitação. |
| `Afastamento` | Cadastro e manutenção de períodos de afastamento de servidores, com reflexos nas regras de suplência. |
| `NucleoServidor` | Gestão dos vínculos entre servidores e núcleos, incluindo titularidade e suplência. |
| `Notificacao` | Persistência dos avisos individuais de ações do atendimento. |
| `Anexo` | Vínculo entre arquivos privados e a solicitação original ou mensagens. |
| `SessaoTempoReal` | Controle de solicitação, aceite, expiração, encerramento e histórico da sessão. |
| `TicketServidor` e `TicketNucleo` | Registro histórico das responsabilidades e dos encaminhamentos do ticket, sujeito às regras de atualização transacional. |

O catálogo de **assuntos** também passou a orientar a integração de referências externas: o tipo de assunto pode exigir um identificador de outro sistema, cuja validação é responsabilidade do backend.

As telas de **Núcleos** e **Servidores** incorporaram a gestão de equipes, posições de chefia, vínculos e afastamentos. As regras de titularidade, suplência efetiva e desativação lógica não dependem apenas das restrições de interface.

---

## 5. Central de notificações

O sistema passou a utilizar a tabela **`Notificacao`** para manter avisos mesmo quando o destinatário não está conectado. A atualização imediata no navegador é realizada pelo Socket.IO; o PostgreSQL permanece como fonte de verdade.

As notificações estão relacionadas a operações como assunção de tickets, respostas assíncronas, pendências, retomadas, encerramentos e solicitações temporárias de conversa ao vivo. Cada registro identifica seu destinatário, tipo, título, conteúdo, eventual ticket relacionado, momento de criação, leitura e expiração, quando aplicável.

O fluxo é:

```text
Ação no atendimento
  → validação e persistência da operação
  → registro da Notificacao
  → evento Socket.IO destinado ao usuário
  → atualização da central no header
```

A central reúne contador de não lidas, lista de avisos, direcionamento ao ticket e comandos de leitura individual ou coletiva. Também contempla sincronização de estado entre abas, sons opcionais e invalidação ou expiração de avisos temporários.

O Socket.IO fornece imediatismo; ao abrir ou atualizar a aplicação, o cliente pode recuperar as notificações persistidas pela API.

---

## 6. Ampliação do ciclo de vida do ticket

As regras de fila, assunção e alternância das respostas foram estabelecidas na Meta 5. Nesta etapa, as telas e os eventos foram integrados a operações complementares do atendimento:

- **Pendência:** registro e apresentação de tickets que aguardam uma providência.
- **Retomada:** retorno do atendimento ao fluxo ativo, conforme as regras de transição.
- **Encerramento e cancelamento:** tratamento dos estados finais e bloqueio de novas ações incompatíveis com eles.
- **Referências externas:** associação de identificadores de processos à solicitação.
- **Notificações:** atualização dos envolvidos quando ocorrem mudanças relevantes.

A separação dos canais de `Mensagem` permanece essencial: `assincrono` representa a comunicação formal; `tempo_real` corresponde às sessões ao vivo. Mensagens do segundo canal não devem alterar a alternância de status das respostas assíncronas.

A consulta ao histórico também distingue os dois canais e seus critérios de visualização. Observadores podem acompanhar o conteúdo assíncrono autorizado, mas não herdam acesso à conversa privada do tempo real.

---

## 7. Anexos — solicitação, respostas e tempo real

O envio de documentos foi incorporado a **três momentos** do atendimento:

| Origem | Vínculo no banco | Apresentação |
|---|---|---|
| Abertura do ticket | `Anexo.ticketId` | Seção “Documentos da solicitação” |
| Resposta assíncrona | `Anexo.mensagemId` | Documentos associados à resposta formal |
| Mensagem em tempo real | `Anexo.mensagemId` | Arquivos da conversa ao vivo |

Cada envio admite **até três arquivos**, de **10 MiB cada**, nos formatos **PDF, JPEG e PNG**. A interface apresenta seleção, pré-visualização, exclusão antes do envio e indicadores de preparação e progresso. A aceitação definitiva é realizada no backend, que verifica limites, tipo declarado e assinatura binária (*magic bytes*).

### 7.1. Reutilização no frontend

O helper **`frontend/javascript/helpers/anexos.js`** centraliza os comportamentos comuns. As páginas `novoAtendimento.js`, `ticket.js` e `tempoReal.js` utilizam essa implementação, mantendo localmente apenas as regras próprias de cada fluxo.

Isso evita manter gerenciadores distintos para seleção, preview, limpeza e download dos mesmos formatos de arquivo.

### 7.2. Storage privado e download

Os arquivos são recebidos temporariamente pelo **Multer**, validados, associados aos registros do banco e movidos para diretórios privados, sob nomes internos gerados pela aplicação.

```text
anexos/
├── tmp/
└── tickets/
    └── {ticketId}/
        ├── solicitacao/
        │   └── {uuid}.{ext}
        └── mensagens/
            └── {mensagemId}/
                └── {uuid}.{ext}
```

As chaves persistidas permitem localizar os arquivos sem expor caminhos absolutos ao cliente. Downloads utilizam **`GET /api/anexos/:id`**, com autenticação e autorização contextual. Os arquivos não são publicados por `express.static` nem recebem tokens na URL.

O backend executa limpeza de temporários e compensações quando falhas tratadas ocorrem durante upload, gravação de metadados ou movimentação física. Banco e sistema de arquivos não formam uma transação única; falhas abruptas continuam sendo um caso de reconciliação futura.

---

## 8. Mensagens em tempo real — persistência HTTP e distribuição Socket.IO

O tempo real continua opcional e vinculado a um ticket. Seu ciclo de sessão permanece controlado no servidor: solicitação, aceite ou recusa, ativação, expiração e encerramento, com proteção de disponibilidade e concorrência.

A integração de anexos consolidou uma divisão de responsabilidades:

```text
Frontend
  → POST /api/tickets/:ticketId/tempo-real/mensagens
  → autorização do participante e verificação da sessão ativa
  → validação de texto e arquivos
  → Mensagem(canal=tempo_real) + Anexo[] persistidos
  → armazenamento privado dos documentos
  → emissão de nova_mensagem pelo Socket.IO existente
  → atualização dos clientes autorizados
```

O endpoint HTTP atende **texto puro**, **texto com anexos** e **somente anexos**. Os arquivos binários não trafegam pelo Socket.IO. O identificador persistido da mensagem permite evitar a duplicação visual entre a resposta HTTP e o evento recebido.

Eventos do Socket.IO continuam responsáveis pela atualização de estado da sessão e pela comunicação imediata. A escrita de mensagens não deve modificar a alternância de estados do canal assíncrono.

---

## 9. Autorização, salas privadas e leitura histórica

A integração separa **participação ativa** de **consulta ao histórico**.

- **Envio:** exige ticket compatível, sessão ativa e usuário autorizado a participar naquele momento. Após encerramento ou mudança de responsabilidade, novos envios são bloqueados.
- **Consulta:** cidadãos e servidores que participaram de uma sessão aceita podem consultar as mensagens e baixar os anexos de seus períodos autorizados, mesmo após o encerramento.
- **Observadores e demais usuários:** o acesso ao ticket ou a uma função administrativa não concede, isoladamente, acesso ao conteúdo privado de uma sessão da qual não participaram.

As salas Socket.IO do ticket passam por validação de entrada e revalidação antes da publicação de eventos privados. Quando um usuário perde a permissão, sua conexão é retirada da sala; a validade do JWT também é verificada durante o uso da conexão.

O histórico é obtido por HTTP autenticado e pode ser apresentado em **modo somente leitura**, com os controles de resposta e upload desabilitados. Preservar os registros não exige manter a sessão ao vivo aberta.

Atualmente, `Mensagem` não possui um relacionamento direto com `SessaoTempoReal`. O acesso histórico é delimitado pelas janelas de aceite e encerramento das sessões; uma futura associação explícita permitirá rastreabilidade mais precisa em auditorias.

---

## 10. Banco de dados e integridade dos anexos

As migrations relacionadas a **notificações** e **anexos** materializam as alterações necessárias para os novos fluxos. A evolução dos documentos foi dividida entre a estrutura inicial de vínculos (`anexos_v1`) e sua proteção de integridade (`anexos_v2`, nome adotado no ambiente de desenvolvimento).

O modelo `Anexo` permite associação a uma solicitação original ou a uma mensagem. Embora os dois campos sejam opcionais individualmente no Prisma, o PostgreSQL exige **exatamente um vínculo** por meio da constraint `anexos_parent_xor`:

```sql
CHECK (
  ("ticketId" IS NOT NULL AND "mensagemId" IS NULL)
  OR
  ("ticketId" IS NULL AND "mensagemId" IS NOT NULL)
)
```

A restrição impede documentos sem origem e documentos associados simultaneamente a dois tipos de registro. Ela pertence ao SQL da migration, não a uma expressão equivalente no `schema.prisma`.

A migration complementar foi aplicada no banco local de desenvolvimento, que posteriormente foi reconstruído com as migrations renomeadas e a seed. Em outros ambientes, a aplicação deve seguir o histórico versionado, sem reescrever migrations já aplicadas.

---

## 11. Endpoints acrescentados ou ampliados nesta meta

As rotas a seguir utilizam o prefixo `/api`; o acesso efetivo é definido pela autenticação e pelas regras do backend.

| Método | Rota | Finalidade |
|---|---|---|
| GET | `/tickets/painel` | Visão integrada do atendente. |
| PATCH | `/tickets/:id/pendente` | Colocar o atendimento em pendência. |
| PATCH | `/tickets/:id/retomar` | Retomar o atendimento. |
| PATCH | `/tickets/:id/cancelar` | Cancelar o ticket conforme as regras de estado. |
| GET | `/referencias-externas/catalogo` | Consultar sistemas de referência disponíveis. |
| GET | `/notificacoes` | Listar avisos persistidos do usuário. |
| GET | `/notificacoes/nao-lidas` | Consultar a quantidade de avisos não lidos. |
| PATCH | `/notificacoes/:id/lida` | Marcar uma notificação como lida. |
| PATCH | `/notificacoes/lidas` | Marcar todas as notificações como lidas. |
| PATCH | `/notificacoes/ticket/:ticketId/lidas` | Marcar notificações relacionadas ao ticket. |
| GET / POST | `/afastamentos/servidor/:servidorId` | Consultar e registrar afastamentos. |
| PUT / DELETE | `/afastamentos/:afastamentoId` | Alterar ou remover um afastamento. |
| POST | `/tickets` | Abertura ampliada para referências e anexos opcionais. |
| POST | `/tickets/:id/respostas` | Resposta formal ampliada para anexos. |
| POST | `/tickets/:ticketId/tempo-real/mensagens` | Persistir mensagens e documentos da sessão ao vivo. |
| GET | `/tickets/:ticketId/mensagens?canal=tempo_real` | Histórico privado de uma sessão autorizada. |
| GET | `/anexos/:id` | Download autenticado dos documentos do atendimento. |


---

## 12. Validação e limites conhecidos

Os testes locais realizados durante esta etapa confirmaram o funcionamento apresentado das interfaces de anexos, autorização e salas Socket.IO, além da aplicação das migrations no banco de desenvolvimento. Essas verificações não representam, por si só, homologação automatizada em todos os ambientes.

Os principais aspectos ainda previstos para evolução são:

- **Vínculo histórico por sessão:** associar `Mensagem` diretamente a `SessaoTempoReal`, eliminando a inferência por intervalos de horário.
- **Interface específica para auditoria:** permitir que um antigo atendente consulte o período em que participou, mesmo sem acesso à página operacional atual do ticket.
- **Idempotência de mensagens:** impedir duplicatas persistidas quando uma requisição HTTP concluída é reenviada por falha de comunicação.
- **Testes de integração e concorrência:** ampliar cenários com dois usuários, trocas de responsabilidade, encerramento durante upload e falhas de armazenamento.
- **Outras telas e regras:** finalizar áreas ainda previstas, como a home do servidor externo.
- **Autenticação e privacidade:** evoluir os mecanismos de revogação e retenção de dados na etapa própria de LGPD.

---

## 13. Resultado da meta

A Meta 6 amplia a base entregue na Meta 5 ao integrar **novos fluxos operacionais, modelos de dados e componentes de interface**: notificações persistentes, gestão institucional, referências externas, afastamentos, documentos protegidos e mensagens ao vivo com consulta histórica autorizada. Provavelmente, antes de adentrarmos na triagem com profundidade, exploraremos os recursos de CI/CD dentro do nosso projeto.
