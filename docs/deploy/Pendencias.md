# ArquipChat — Caderno único de PENDÊNCIAS ABERTAS

**Atualizado em:** 27/10/2026  
**Base de referência:** caderno consolidado até AC-049, entregas dos patches até 27/10 e confirmações do desenvolvedor.  
**Objetivo:** registrar somente o que ainda exige **homologação, decisão, melhoria estrutural ou implementação**. Os itens já corrigidos e validados não são repetidos como defeitos ativos.

> **Critério importante:** "patch entregue" não é "correção homologada". O último ZIP **completo** do projeto é de 20/10; alguns patches posteriores foram aplicados na branch do desenvolvedor, mas ainda não existe aqui um novo ZIP integral dessa branch. Este caderno não presume testes que não foram informados.

## 1. Correções entregues — confirmar homologação

| ID | Situação conhecida | O que falta validar / decisão |
|---|---|---|
| **AC-036** | Patch de rejeição de `?nivel` inválido entregue | Build + `400` para filtro inválido, vazio e duplicado; `200` quando válido; teste no novo CI. |
| **AC-030** | Patch de restrição a `GET /servidores/:id` entregue | Cidadão e servidor de outro perfil => `403`; próprio servidor ativo/admin => acesso legítimo; outros consumidores não quebram. |
| **AC-032** | Patch de `select` explícito entregue | Conferir campos necessários nas interfaces, diretórios e queries indiretas por núcleos/equipes; e-mail e matrícula conforme política de privacidade. |
| **AC-033/034/037** | **Observadores v2 aplicados, inclusive migration**, conforme confirmação do desenvolvedor. Política aprovada: apenas **dono ou atendente responsável** convida; qualquer conta ativa pode aceitar/recusar; observador recebe acompanhamento e leitura, sem novos poderes operacionais. | Homologar convite pendente/aceito/recusado, dados mínimos, revogação, notificações e testes de múltiplas contas; automatização inicial neste kit. **Não reaplicar patches v1.** |
| **AC-042** | Timeline v2 compatível com observadores entregue; arquivos discutidos para manutenção | Conferir a integração real na branch, atualização em UI e ausência de GET duplicado; teste visual manual. |
| **AC-043** | GET puro e PATCH de `vistoEm` entregues, arquivos discutidos para manutenção | Validar destinatários, cursor e ausência de efeitos colaterais; novo teste HTTP no kit. |
| **AC-041** | Patch de avatar enviado | Validar iniciais do perfil salvo, fallback sem dados e logout. Origem confiável definitiva do perfil será tratada na última meta de autenticação. |
| **AC-047** | Patch para retirar flag de sidebar sem consumidor enviado | Confirmar navegação de servidor sem regressão. Decidir separadamente se haverá página/sidebar **homeServidor/servidor-externo** específica (estrutura ainda vazia no ZIP integral). |
| **AC-050** | Colocar a identificação do ticket que recebeu um upload de anexo; hoje, as pastas criadas com anexos apenas separa como "ticket" ou "mensagem". |

## 2. Decisões institucionais/arquitetura ainda abertas

| ID | Decisão pendente | Observação |
|---|---|---|
| **AC-005** | Chefia deve administrar **somente núcleos que administra** (regra já definida), mas ainda falta implementar escopo estrutural definitivo. | **Adiada** até a revisão das regras de núcleos; não bloquear Meta 7. |
| **AC-010** | Admin sem perfil operacional de servidor pode assumir ticket ou só gerenciá-lo? | Harmonizar rota e regras após decisão. |
| **AC-026** | Núcleos podem nascer temporariamente sem titular durante configuração? | Remoção/transferência de titular existente já tem proteções, mas política de criação permanece aberta. |
| **AC-025** | Adotar índices únicos parciais no PostgreSQL para limitar titular/suplente por núcleo? | Requer revisar histórico e constraints atuais e limpar duplicidades antes da migration. |
| **AC-045** | Hospedar Bootstrap Icons localmente ou autorizar CDN institucionalmente? | Decidir antes de deploy com rede/CSP restritiva. |
| **AC-047 (funcional)** | Há uma experiência específica para servidor externo e quando será construída? | Não criar sidebar ou página fictícia agora. |
| **AC-032/037 (dados)** | Quais dados de contato do diretório de equipes são realmente necessários a cada papel? | Conferir finalidade de exibição de e-mail, matrícula e outros dados sob política de minimização. |

## 3. Melhorias técnicas opcionais / preparação de ambiente

| ID | Melhoria | Quando |
|---|---|---|
| **AC-006** | Rejeitar `nucleoId` malformado (`NaN`, `Infinity`, múltiplos valores, inteiro fora da faixa), sem afrouxar escopo permitido. | Patch pequeno independente. |
| **AC-020** | Evitar exibir 60 s provisórios antes da chegada do `expiraEm` real. | Ajuste de UX, baixo impacto. |
| **Storage** | Chamar `garantirEstruturaStorage()` na inicialização; documentar `UPLOAD_DIR`, permissões, persistência e backups. | Antes de homologação/CD; uso atual já cria caminhos sob demanda. |
| **AC-025/026/027** | Adicionar testes de concorrência para titular/suplente, transferência e desativação versus vínculos. | Evolução do CI, com PostgreSQL efêmero. |
| **AC-013/016** | Automatizar regressões de expiração/aceite e corridas Socket.IO já corrigidas manualmente. | Próxima suíte especializada; não inclusas no primeiro kit. |
| **Anexos / AC-049** | Download **voltou a funcionar** no teste local; causa original não determinada. Manter acompanhamento se reproduzir; adicionar teste autenticado de download de bytes em armazenamento efêmero futuramente. | **Não tratar como falha ativa confirmada**. |
| **HTTPS / infraestrutura / LGPD** | O `run dev` publica URL **HTTP** no IP local; testar HTTPS válido no proxy reverso e download de arquivos em homologação. Reforçar CSP/CORS/origens e política de anexos. | Pode ficar para etapa de infraestrutura/LGPD, **mas não usar dados pessoais reais ou expor a rede pública antes de TLS**. Confirmar no Network a URL de cada download. |
| **CI/Rulesets** | Administrador deve exigir jobs de CI nas Rulesets da branch protegida. Novo workflow `regras-criticas.yml` contém quatro testes reais (AC-030/032/034/036/037/043). | Rodar primeiro PR; torná-lo obrigatório depois de ficar verde. |

## 4. Última meta — reformulação de autenticação (ADIADA POR DECISÃO)

A nova autenticação **será a última grande meta** de desenvolvimento, após as metas funcionais, conforme decisão expressa do desenvolvedor. Não converter esses itens em patches parciais incompatíveis com a arquitetura futura sem necessidade imediata de mitigação.

| ID | Assunto | Escopo a decidir/implementar |
|---|---|---|
| **AC-028** | Tipagem do JWT | Validação estrutural em runtime, claims e limites de autorização. |
| **AC-029** | Revogação após bloqueio/rebaixamento | Sessões ou tokens inválidos deixarem de autorizar acesso; revogação por dispositivo quando apropriado. |
| **AC-035** | Socket.IO mantém acesso após mudança de conta | Revogação/conexões/salas/eventos privados; revalidação de identidade e permissões. |
| **AC-046** | Guardas de interface privadas | Páginas protegidas e UX para sessão vencida/sem sessão, alinhadas à autenticação nova. |
| **Arquitetura da autenticação** | `localStorage`/JWT singular | Escolher formalmente sessão opaca em cookie ou access+refresh em cookies `HttpOnly`, `Secure`, `SameSite`, CSRF, expiração, rotação, reconexões e logout. |

**Ressalva de segurança:** adiar essa implementação **não equivale a declarar o sistema pronto para produção com o risco atual**. HTTPS, escopo de acesso e dados pessoais exigem controles adequados antes de uso institucional real.

