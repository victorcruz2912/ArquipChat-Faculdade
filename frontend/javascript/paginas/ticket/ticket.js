if (!protegerPagina()) {
  throw new Error("redirecionando para login");
}

// ============================================================
// Constantes
// (no topo de propósito: nada aqui pode cair em TDZ, mesmo que
// alguma função passe a ser chamada de forma síncrona no futuro)
// ============================================================
const STATUS_ROTULO = {
  em_analise: "Em análise",
  aberto: "Aberto",
  em_atendimento: "Em atendimento",
  respondido: "Respondido",
  pendente: "Pendente",
  encerrado: "Encerrado",
  cancelado: "Cancelado",
};

// TODO(design): alinhar com os selos de listagem.css — hoje
// "aberto" e "respondido" compartilham o verde.
const STATUS_CLASSE = {
  em_analise: "ticket-selo-cinza",
  aberto: "ticket-selo-verde",
  em_atendimento: "ticket-selo-ambar",
  respondido: "ticket-selo-verde",
  pendente: "ticket-selo-ambar",
  encerrado: "ticket-selo-cinza",
  cancelado: "ticket-selo-cinza",
};

// Enum PrioridadeTicket: baixa | media | alta | urgente
const PRIORIDADE_ROTULO = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};

const SISTEMA_EXTERNO_ROTULO = {
  SEI: "Processo SEI",
  SIMPROC: "Processo SIMPROC",
  NUPI: "NUPI",
  CAC: "CAC",
  SIP: "SIP",
  DIARIO_OFICIAL: "Diário Oficial",
};

/*
 * Rolagem da conversa.
 * Com ROLAR_SEMPRE = false, a mensagem nova só puxa a tela para o fim se
 * o usuário já estava lá (ou se a mensagem é dele). Quem subiu para ler o
 * histórico não é arrancado de onde estava: recebe o botão "Nova mensagem".
 */
const ROLAR_SEMPRE = false;
const DISTANCIA_FIM_PX = 80; // "perto o bastante" do fim conta como estar no fim

const CONFIRMACOES_ACAO = {
  cancelar: "Cancelar este chamado? Essa ação é final.",
  pendente:
    "Marcar este atendimento como pendente? Uma conversa ao vivo ativa será encerrada.",
  retomar: null,
  encerrar: "Encerrar este atendimento? Essa ação é final.",
};



// ============================================================
// Contexto da página
// ============================================================
const params = new URLSearchParams(window.location.search);
const ticketId = Number(params.get("ticket"));
const acaoInicial = params.get("acao");
const usuarioLogado = usuarioAtual();

const porId = (id) => document.getElementById(id);

// ---------- Elementos: cabeçalho ----------
const ticketCarregando = porId("ticketCarregando");
const ticketConteudoCabecalho = porId("ticketConteudoCabecalho");
const ticketNumero = porId("ticketNumero");
const ticketTitulo = porId("ticketTitulo");
const ticketStatus = porId("ticketStatus");
const ticketAssunto = porId("ticketAssunto");
const ticketPrioridade = porId("ticketPrioridade");
const ticketNucleo = porId("ticketNucleo");
const ticketAbertoEm = porId("ticketAbertoEm");
const ticketMenuBotao = porId("ticketMenuBotao");
const ticketMenuLista = porId("ticketMenuLista");

// ---------- Elementos: contexto ----------
const ticketPessoas = porId("ticketPessoas");
const ticketSolicitante = porId("ticketSolicitante");
const ticketSolicitanteSelo = porId("ticketSolicitanteSelo");
const ticketAtendimento = porId("ticketAtendimento");
const ticketAtendimentoSelo = porId("ticketAtendimentoSelo");
const ticketReferenciasSecao = porId("ticketReferenciasSecao");
const ticketReferencias = porId("ticketReferencias");
const ticketDescricaoSecao = porId("ticketDescricaoSecao");
const ticketDescricao = porId("ticketDescricao");
const ticketAnexosSecao = porId("ticketAnexosSecao");
const ticketAnexosContagem = porId("ticketAnexosContagem");
const ticketAnexos = porId("ticketAnexos");

// ---------- Elementos: conversa ----------
const conversaRolagem = porId("conversaRolagem");
const btnNovasMensagens = porId("btnNovasMensagens");
const btnAtualizarConversa = porId("btnAtualizarConversa");
const threadMensagens = porId("threadMensagens");
const estadoConversa = porId("estadoConversa");
const areaResponder = porId("areaResponder");
const compositorTravaTexto = porId("compositorTravaTexto");
const campoResposta = porId("campoResposta");
const btnResponder = porId("btnResponder");
const erroResposta = porId("erroResposta");
const btnResponderTexto = porId("btnResponderTexto");
const btnAnexar = porId("btnAnexar");
const inputAnexos = porId("inputAnexos");
const listaAnexosSelecionados = porId("listaAnexosSelecionados");

// ---------- Elementos: barra de assumir ----------
const ticketBarraAssumir = porId("ticketBarraAssumir");
const btnAssumirTicket = porId("btnAssumirTicket");
const btnTransferirTicket = porId("btnTransferirTicket");

// ---------- Estado ----------
let ticketAtual = null;
let mensagensAtuais = null; // null = ainda não carregou / falhou
let erroMensagens = false;
let enviandoResposta = false;
let gerenciadorAnexos = null;
let primeiraRenderizacaoConversa = true;
let ultimaChaveMensagem = null;
let versaoAtualizacaoAssincrona = 0;
let leituraEmAndamento = false;
let ultimoCursorDeLeitura = 0;

// ---------- Navegação ----------
const voltar = document.querySelector(".voltar");
if (voltar) {
  voltar.href =
    window.arquipUrl(
      ehEquipe()
        ? "/homeAtendente"
        : "/homeUsuario"
    );
}

[
  "arquip:ticket-assumido",
  "arquip:ticket-respondido",
  "arquip:ticket-retomado",
  "arquip:ticket-pendente",
  "arquip:ticket-encerrado",
  "arquip:ticket-cancelado",
].forEach((evento) =>
  document.addEventListener(evento, receberTicketAtualizado)
);

// ============================================================
// Inicialização
// ============================================================
async function iniciar() {
  if (!ticketId) {
    window.location.href =
      window.arquipUrl(
        ehEquipe()
          ? "/homeAtendente"
          : "/homeUsuario"
      );
    return;
  }

  ligarEventosTicket();

  await Promise.all([carregarTicket(), carregarMensagens()]);

  void marcarNotificacoesTicketComoLidas();

  aplicarAcaoInicial();
}

/*
 * Todos os listeners de elementos FIXOS do EJS são ligados uma única vez aqui.
 * O menu é re-renderizado, por isso usa delegação no container.
 */
function ligarEventosTicket() {
  btnResponder?.addEventListener("click", responder);
  campoResposta?.addEventListener("input", atualizarBotaoEnviar);

  configurarGerenciadorAnexos();

  conversaRolagem?.addEventListener("scroll", () => {
    if (estaNoFimDaConversa()) esconderAvisoNovasMensagens();
    void confirmarLeituraSeVisivel();
  });
  window.addEventListener("scroll", () => void confirmarLeituraSeVisivel(), { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void confirmarLeituraSeVisivel();
  });
  btnNovasMensagens?.addEventListener("click", () => rolarConversaParaFim(true));
  btnAtualizarConversa?.addEventListener("click", async () => {
    btnAtualizarConversa.disabled = true;
    try {
      await carregarMensagens();
    } finally {
      btnAtualizarConversa.disabled = false;
    }
  });

  ticketMenuBotao?.addEventListener("click", alternarMenuTicket);
  ticketMenuLista?.addEventListener("click", cliqueNoMenuTicket);

  document.addEventListener("click", (evento) => {
    if (
      !ticketMenuLista?.hidden &&
      !evento.target.closest(".ticket-menu")
    ) {
      fecharMenuTicket();
    }
  });

  document.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape" && !ticketMenuLista?.hidden) {
      fecharMenuTicket();
      ticketMenuBotao?.focus();
    }
  });

  btnAssumirTicket?.addEventListener("click", assumirDaqui);
  btnTransferirTicket?.addEventListener("click", solicitarTransferencia);
}

async function marcarNotificacoesTicketComoLidas() {
  try {
    const resposta = await api.patch(`/notificacoes/ticket/${ticketId}/lidas`);

    document.dispatchEvent(
      new CustomEvent("arquip:notificacoes-ticket-lidas", {
        detail: {
          ticketId,
          atualizadas: resposta?.atualizadas ?? 0,
          lidaEm: resposta?.lidaEm ?? new Date().toISOString(),
        },
      })
    );
  } catch (erro) {
    console.warn(
      "Não foi possível sincronizar as notificações deste atendimento:",
      erro
    );
  }
}

function aplicarAcaoInicial() {
  if (!acaoInicial) {
    return;
  }

  if (acaoInicial === "responder") {
    // O compositor agora está sempre visível; o que importa é estar liberado.
    if (campoResposta && !campoResposta.disabled) {
      areaResponder.scrollIntoView({ behavior: "smooth", block: "center" });
      campoResposta.focus();
    }

    limparAcaoDaUrl();
    return;
  }

  if (acaoInicial === "detalhes") {
    const destino = ticketPessoas ?? ticketConteudoCabecalho;
    destino?.scrollIntoView({ behavior: "smooth", block: "start" });
    limparAcaoDaUrl();
  }

  // acao=tempo-real é tratada pelo tempoReal.js.
}

function limparAcaoDaUrl() {
  const url = new URL(window.location.href);
  url.searchParams.delete("acao");
  window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
}

// ============================================================
// Ticket
// ============================================================
async function carregarTicket() {
  try {
    ticketAtual = await api.get(`/tickets/${ticketId}`);
    aplicarTicket(ticketAtual);
  } catch (err) {
    mostrarErroCarregamento(
      err?.message || "Não foi possível carregar este atendimento."
    );
  }
}

/** Ponto único de atualização da tela a partir de um ticket. */
function aplicarTicket(ticket) {
  renderizarTicket(ticket);
  configurarResposta(ticket);
  // O ticket pode terminar de carregar depois do histórico.
  requestAnimationFrame(() => void confirmarLeituraSeVisivel());
  atualizarTimeline();
}

function renderizarTicket(ticket) {
  renderizarCabecalho(ticket);
  renderizarPessoas(ticket);
  renderizarReferenciasExternas(ticket.referenciasExternas ?? []);
  renderizarDescricao(ticket.descricao);
  renderizarDocumentosSolicitacao(ticket.anexos ?? []);
  renderizarMenuTicket(ticket);
  atualizarEstadoConversa();
  publicarContextoTicket(ticket);
}

function renderizarCabecalho(ticket) {
  ticketNumero.textContent = `#${ticket.id}`;
  ticketTitulo.textContent = ticket.titulo || "Atendimento";

  ticketStatus.textContent = rotuloStatus(ticket.status);
  ticketStatus.className = `ticket-selo ${classeStatus(ticket.status)}`;

  const assunto = ticket.assunto?.nome ?? "Sem assunto";
  ticketAssunto.textContent = assunto;
  ticketAssunto.title = assunto; // texto truncado com reticências no CSS

  renderizarPrioridade(ticket.prioridade);
  renderizarNucleo(ticket.nucleo);

  ticketAbertoEm.textContent = formatarData(ticket.criadoEm);

  ticketCarregando.hidden = true;
  ticketConteudoCabecalho.hidden = false;
}

function renderizarPrioridade(prioridade) {
  ticketPrioridade.replaceChildren();

  const rotulo = PRIORIDADE_ROTULO[prioridade];
  if (!rotulo) {
    ticketPrioridade.textContent = "—";
    return;
  }

  const marcador = document.createElement("span");
  // Só entra na classe valor que existe no mapa (enum validado acima).
  marcador.className = `ticket-prioridade ticket-prioridade-${prioridade}`;
  marcador.textContent = rotulo;
  ticketPrioridade.appendChild(marcador);
}

function renderizarNucleo(nucleo) {
  ticketNucleo.replaceChildren();

  if (!nucleo?.sigla) {
    ticketNucleo.textContent = "Em análise";
    return;
  }

  const chip = document.createElement("span");
  chip.className = "ticket-chip";
  chip.textContent = nucleo.sigla;
  if (nucleo.nome) {
    chip.title = nucleo.nome;
  }
  ticketNucleo.appendChild(chip);
}

function renderizarDocumentosSolicitacao(anexos) {
  const lista = Array.isArray(anexos) ? anexos : [];

  if (!ticketAnexosSecao || !ticketAnexos) {
    return;
  }

  ticketAnexosSecao.hidden = lista.length === 0;

  if (!lista.length) {
    ticketAnexos.replaceChildren();
    return;
  }

  if (ticketAnexosContagem) {
    ticketAnexosContagem.textContent =
      lista.length === 1
        ? '1 documento'
        : `${lista.length} documentos`;
  }

  window.ArquipAnexos.renderizarPersistidos(
    ticketAnexos,
    lista,
    api
  );
}

function mostrarErroCarregamento(mensagem) {
  ticketConteudoCabecalho.hidden = true;
  ticketBarraAssumir.hidden = true;

  ticketCarregando.hidden = false;
  ticketCarregando.classList.add("erro");
  ticketCarregando.innerHTML = `
    <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
    <span>${escapar(mensagem)}</span>
  `;

  travarCompositor("Não foi possível carregar o atendimento.");
}

// ============================================================
// Pessoas
// ============================================================
function renderizarPessoas(ticket) {
  if (!ticketSolicitante || !ticketAtendimento) {
    return;
  }

  renderizarSolicitante(ticket.usuario);
  renderizarAtendimento(ticket);

  ticketPessoas.hidden = false;
}

function renderizarSolicitante(solicitante) {
  if (!solicitante) {
    definirSelo(ticketSolicitanteSelo, null);
    ticketSolicitante.innerHTML = estadoVazioHtml(
      "Dados do solicitante indisponíveis."
    );
    return;
  }

  const souSolicitante = solicitante.id === usuarioLogado?.sub;

  definirSelo(
    ticketSolicitanteSelo,
    souSolicitante ? "Você abriu este chamado" : "Solicitante do chamado",
    "ticket-selo-verde"
  );

  ticketSolicitante.innerHTML = pessoaHtml({
    nome: solicitante.nome,
    afiliacao: solicitante.afiliacao,
    vinculo: rotuloVinculo(solicitante),
    email: solicitante.email,
  });
}

function renderizarAtendimento(ticket) {
  const servidor = ticket.servidor;

  if (servidor?.usuario) {
    const souAtendente = servidor.usuario.id === usuarioLogado?.sub;
    const finalizado = ehFinalizado(ticket);

    definirSelo(
      ticketAtendimentoSelo,
      finalizado
        ? "Atendimento finalizado"
        : souAtendente
          ? "Você é o responsável"
          : "Em atendimento",
      finalizado ? "ticket-selo-cinza" : "ticket-selo-azul"
    );

    ticketAtendimento.innerHTML = pessoaHtml({
      nome: servidor.usuario.nome,
      afiliacao: servidor.cargo || "Servidor responsável",
      vinculo: null,
      email: servidor.usuario.email,
    });
    return;
  }

  const sigla = ticket.nucleo?.sigla;

  if (ehFinalizado(ticket)) {
    definirSelo(ticketAtendimentoSelo, "Sem responsável", "ticket-selo-cinza");
    ticketAtendimento.innerHTML = aguardandoHtml({
      titulo: "Sem atendente",
      fila: null,
      descricao: "O chamado foi finalizado antes de ser assumido.",
    });
    return;
  }

  if (!sigla) {
    definirSelo(ticketAtendimentoSelo, "Em triagem", "ticket-selo-cinza");
    ticketAtendimento.innerHTML = aguardandoHtml({
      titulo: "Aguardando triagem",
      fila: null,
      descricao: "Aguardando definição do núcleo responsável.",
    });
    return;
  }

  definirSelo(ticketAtendimentoSelo, `Fila Ativa ${sigla}`, "ticket-selo-ambar");
  ticketAtendimento.innerHTML = aguardandoHtml({
    titulo: "Aguardando atendente",
    fila: `Fila ${sigla}`,
    descricao: "Chamado pendente de operador responsável.",
  });
}

/**
 * Vínculo exibido ao lado da afiliação ("Servidor Efetivo" no mockup).
 * O schema não tem campo de vínculo: usamos Servidor.cargo quando o
 * backend o incluir em ticket.usuario.servidor; senão, caímos no nível.
 */
function rotuloVinculo(usuario) {
  if (usuario.servidor?.cargo) {
    return usuario.servidor.cargo;
  }
  if (usuario.nivel === "servidor" || usuario.nivel === "admin") {
    return "Servidor";
  }
  if (usuario.nivel === "usuario") {
    return "Munícipe";
  }
  return null; // backend não mandou nada: não inventamos
}

function definirSelo(elemento, texto, classe = "ticket-selo-cinza") {
  if (!elemento) {
    return;
  }
  if (!texto) {
    elemento.hidden = true;
    elemento.textContent = "";
    return;
  }
  elemento.hidden = false;
  elemento.className = `ticket-selo ${classe}`;
  elemento.textContent = texto;
}

function pessoaHtml({ nome, afiliacao, vinculo, email }) {
  const detalhe = [
    afiliacao ? `<span>${escapar(afiliacao)}</span>` : "",
    afiliacao && vinculo
      ? `<span class="ticket-pessoa-separador" aria-hidden="true">•</span>`
      : "",
    vinculo ? `<span class="ticket-pessoa-vinculo">${escapar(vinculo)}</span>` : "",
  ].join("");

  const rodape = email
    ? `
      <p class="ticket-card-rodape">
        <i class="bi bi-envelope" aria-hidden="true"></i>
        <span>${escapar(email)}</span>
      </p>`
    : `<p class="ticket-card-rodape ticket-card-rodape-vazio" aria-hidden="true"></p>`;

  return `
    <div class="ticket-pessoa">
      <span class="ticket-pessoa-avatar" aria-hidden="true">
        ${escapar(iniciais(nome))}
      </span>
      <div class="ticket-pessoa-dados">
        <strong>${escapar(nome || "—")}</strong>
        ${detalhe ? `<p class="ticket-pessoa-detalhe">${detalhe}</p>` : ""}
      </div>
    </div>
    ${rodape}
  `;
}

function aguardandoHtml({ titulo, fila, descricao }) {
  return `
    <div class="ticket-pessoa ticket-pessoa-aguardando">
      <span class="ticket-pessoa-avatar ticket-pessoa-avatar-vazio" aria-hidden="true">
        <i class="bi bi-headset"></i>
      </span>
      <div class="ticket-pessoa-dados">
        <strong>
          ${escapar(titulo)}
          ${fila ? `<span class="ticket-pessoa-fila">(${escapar(fila)})</span>` : ""}
        </strong>
        <p class="ticket-pessoa-detalhe">${escapar(descricao)}</p>
      </div>
    </div>
    <p class="ticket-card-rodape ticket-card-rodape-vazio" aria-hidden="true"></p>
  `;
}

function estadoVazioHtml(mensagem) {
  return `<p class="ticket-contexto-vazio">${escapar(mensagem)}</p>`;
}

// ============================================================
// Referências externas
// ============================================================
function renderizarReferenciasExternas(referencias) {
  if (!ticketReferencias || !ticketReferenciasSecao) {
    return;
  }

  if (!referencias.length) {
    ticketReferencias.innerHTML = "";
    ticketReferenciasSecao.hidden = true;
    return;
  }

  ticketReferenciasSecao.hidden = false;

  ticketReferencias.innerHTML = referencias
    .map(
      (referencia) => `
        <div class="ticket-referencia">
          <div class="ticket-referencia-identidade">
            <span class="ticket-referencia-sistema">
              ${escapar(rotuloSistemaExterno(referencia.sistemaExterno))}
            </span>
            <strong>${escapar(referencia.numeroExterno)}</strong>
          </div>
          <button
            type="button"
            class="ticket-referencia-copiar"
            data-copiar-referencia="${escaparAtributo(referencia.numeroExterno)}"
            title="Copiar referência"
            aria-label="Copiar ${escaparAtributo(referencia.numeroExterno)}"
          >
            <i class="bi bi-copy" aria-hidden="true"></i>
            <span>Copiar</span>
          </button>
        </div>
      `
    )
    .join("");

  ticketReferencias
    .querySelectorAll("[data-copiar-referencia]")
    .forEach((botao) =>
      botao.addEventListener("click", () => copiarReferencia(botao))
    );
}

async function copiarReferencia(botao) {
  const valor = botao.dataset.copiarReferencia;
  if (!valor) {
    return;
  }

  try {
    await navigator.clipboard.writeText(valor);

    const icone = botao.querySelector("i");
    const texto = botao.querySelector("span");

    if (icone) icone.className = "bi bi-check2";
    if (texto) texto.textContent = "Copiado";
    botao.classList.add("copiado");

    setTimeout(() => {
      if (icone) icone.className = "bi bi-copy";
      if (texto) texto.textContent = "Copiar";
      botao.classList.remove("copiado");
    }, 1400);
  } catch {
    // Fora de contexto seguro o número continua selecionável manualmente.
  }
}

function rotuloSistemaExterno(sistema) {
  return SISTEMA_EXTERNO_ROTULO[sistema] ?? sistema ?? "Referência externa";
}

// ============================================================
// Descrição
// ============================================================
function renderizarDescricao(descricao) {
  if (!ticketDescricao || !ticketDescricaoSecao) {
    return;
  }

  const texto = descricao?.trim();

  // Sem descrição o card some (o mockup não reserva espaço para ela).
  ticketDescricao.textContent = texto ?? "";
  ticketDescricaoSecao.hidden = !texto;
}

// ============================================================
// Menu "⋮" — ações do estado do ticket
// ============================================================
function renderizarMenuTicket(ticket) {
  if (!ticketMenuLista) {
    return;
  }

  const acoes = acoesDisponiveis(ticket);

  const itensEstado = acoes
    .map(
      (acao) => `
        <button
          type="button"
          role="menuitem"
          class="ticket-menu-item ${acao.classe}"
          data-acao="${acao.id}"
        >
          <i class="bi ${acao.icone}" aria-hidden="true"></i>
          <span>${escapar(acao.texto)}</span>
        </button>
      `
    )
    .join("");

  ticketMenuLista.innerHTML = `
    ${itensEstado}
    ${acoes.length ? `<hr class="ticket-menu-divisor" role="separator">` : ""}
    <button type="button" role="menuitem" class="ticket-menu-item" data-acao="copiar-link">
      <i class="bi bi-link-45deg" aria-hidden="true"></i>
      <span>Copiar link do atendimento</span>
    </button>
  `;
}

/** Mesmas regras da versão anterior, só que retornando dados. */
function acoesDisponiveis(ticket) {
  const acoes = [];
  const finalizado = ehFinalizado(ticket);
  const responsavel = temResponsavel(ticket);

  if (
    !finalizado &&
    souDono(ticket) &&
    !responsavel &&
    (ticket.status === "em_analise" || ticket.status === "aberto")
  ) {
    acoes.push({
      id: "cancelar",
      texto: "Cancelar chamado",
      icone: "bi-x-circle",
      classe: "perigo",
    });
  }

  if (
    !finalizado &&
    souResponsavel(ticket) &&
    (ticket.status === "em_atendimento" || ticket.status === "respondido")
  ) {
    acoes.push({
      id: "pendente",
      texto: "Marcar pendente",
      icone: "bi-pause-circle",
      classe: "",
    });
  }

  if (!finalizado && souResponsavel(ticket) && ticket.status === "pendente") {
    acoes.push({
      id: "retomar",
      texto: "Retomar atendimento",
      icone: "bi-play-circle",
      classe: "",
    });
  }

  const podeEncerrar =
    responsavel &&
    ["em_atendimento", "respondido", "pendente"].includes(ticket.status) &&
    (souDono(ticket) ||
      souResponsavel(ticket) ||
      usuarioLogado?.nivel === "admin");

  if (podeEncerrar) {
    acoes.push({
      id: "encerrar",
      texto: "Encerrar atendimento",
      icone: "bi-check2-circle",
      classe: "",
    });
  }

  return acoes;
}

function alternarMenuTicket() {
  if (ticketMenuLista.hidden) {
    abrirMenuTicket();
  } else {
    fecharMenuTicket();
  }
}

function abrirMenuTicket() {
  ticketMenuLista.hidden = false;
  ticketMenuBotao.setAttribute("aria-expanded", "true");
  ticketMenuLista.querySelector("[role='menuitem']")?.focus();
}

function fecharMenuTicket() {
  if (!ticketMenuLista || !ticketMenuBotao) {
    return;
  }
  ticketMenuLista.hidden = true;
  ticketMenuBotao.setAttribute("aria-expanded", "false");
}

function cliqueNoMenuTicket(evento) {
  const item = evento.target.closest("[data-acao]");
  if (!item || item.disabled) {
    return;
  }

  const acao = item.dataset.acao;

  if (acao === "copiar-link") {
    copiarLinkTicket(item);
    return;
  }

  fecharMenuTicket();
  executarAcaoEstado(acao);
}

async function copiarLinkTicket(item) {
  const url = new URL(window.location.href);
  url.searchParams.delete("acao");

  const rotulo = item.querySelector("span");

  try {
    await navigator.clipboard.writeText(url.toString());
    if (rotulo) rotulo.textContent = "Link copiado";
  } catch {
    if (rotulo) rotulo.textContent = "Não foi possível copiar";
  }

  setTimeout(() => {
    if (rotulo) rotulo.textContent = "Copiar link do atendimento";
    fecharMenuTicket();
  }, 900);
}

async function executarAcaoEstado(acao) {
  if (!(acao in CONFIRMACOES_ACAO)) {
    return;
  }

  const pergunta = CONFIRMACOES_ACAO[acao];
  if (pergunta && !window.confirm(pergunta)) {
    return;
  }

  ticketMenuBotao.disabled = true;

  try {
    const atualizado = await api.patch(`/tickets/${ticketId}/${acao}`);
    ticketAtual = { ...ticketAtual, ...atualizado };
    aplicarTicket(ticketAtual);
  } catch (err) {
    alert(err?.message || "Não foi possível atualizar o atendimento.");
    await carregarTicket();
  } finally {
    ticketMenuBotao.disabled = false;
  }
}

// ============================================================
// Linha do tempo: sem segunda consulta ao ticket ou às mensagens.
// ============================================================
function atualizarTimeline() {
  window.ArquipTimeline?.renderizar?.(ticketAtual, mensagensAtuais);
}

// ============================================================
// Conversa assíncrona
// ============================================================
async function carregarMensagens() {
  const versaoNoInicio = versaoAtualizacaoAssincrona;
  try {
    const mensagens = await api.get(`/tickets/${ticketId}/mensagens`);
    mensagensAtuais = Array.isArray(mensagens) ? mensagens : [];
    erroMensagens = false;
    renderizarMensagens(mensagensAtuais);
    atualizarTimeline();
    // A rolagem inicial ocorre em rAF; confirmar depois da posição final.
    requestAnimationFrame(() => void confirmarLeituraSeVisivel());

    // Não esconde o aviso se houve outro evento durante a requisição.
    if (versaoNoInicio === versaoAtualizacaoAssincrona) {
      esconderAvisoAtualizacaoConversa();
    }
  } catch {
    mensagensAtuais = null;
    erroMensagens = true;
    threadMensagens.innerHTML = "";
    atualizarTimeline();
  }

  atualizarEstadoConversa();
}

/**
 * Confirma somente o que foi carregado e alcançado na conversa formal.
 * Não altera o canal ao vivo, não marca mensagens pelo GET e não autoriza
 * que observadores ou colegas confirmem leitura em nome do responsável.
 */
async function confirmarLeituraSeVisivel() {
  if (leituraEmAndamento || !ticketAtual || !mensagensAtuais?.length ||
      document.hidden || !conversaRolagem || !estaNoFimDaConversa()) return;

  // Não basta a aba estar ativa: o usuário precisa ter chegado à conversa.
  const area = conversaRolagem.getBoundingClientRect();
  if (area.bottom <= 0 || area.top >= window.innerHeight) return;

  const souLeitor = souDono(ticketAtual) || souResponsavel(ticketAtual);
  if (!souLeitor) return;

  const tipos = souDono(ticketAtual)
    ? new Set(["servidor", "sistema"])
    : new Set(["usuario"]);
  const naoVistas = mensagensAtuais.filter((m) =>
    m.canal !== "tempo_real" && tipos.has(m.tipoRemetente) &&
    !m.vistoEm && Number.isSafeInteger(m.id)
  );
  if (!naoVistas.length) return;

  const ateMensagemId = naoVistas.reduce((max, m) => Math.max(max, m.id), 0);
  if (ateMensagemId <= ultimoCursorDeLeitura) return;

  leituraEmAndamento = true;
  try {
    const resposta = await api.patch(
      `/tickets/${ticketId}/mensagens/vistas`, { ateMensagemId }
    );
    ultimoCursorDeLeitura = Math.max(ultimoCursorDeLeitura, ateMensagemId);
    // Reflete o ACK localmente, evitando envios repetidos até o próximo GET.
    for (const mensagem of mensagensAtuais ?? []) {
      if (tipos.has(mensagem.tipoRemetente) && !mensagem.vistoEm &&
          mensagem.id <= ateMensagemId) {
        mensagem.vistoEm = resposta.vistoEm;
      }
    }
  } catch (erro) {
    // Leitura não deve bloquear a conversa. Um próximo scroll pode tentar novamente.
    console.warn("Não foi possível confirmar leitura das mensagens:", erro);
  } finally {
    leituraEmAndamento = false;
  }
}

function renderizarMensagens(mensagens) {
  // Medir antes de limpar a thread evita perder a posição de leitura.
  const estavaNoFim = estaNoFimDaConversa();
  const posicaoAnterior = conversaRolagem?.scrollTop ?? 0;
  const chaveAnterior = ultimaChaveMensagem;

  threadMensagens.innerHTML = "";

  for (const mensagem of mensagens) {
    const ehMinha = mensagem.usuarioId === usuarioLogado?.sub;
    const autor = rotuloAutor(mensagem, ehMinha);
    const visto =
      ehMinha && mensagem.vistoEm
        ? ` · <span class="visto">✓ Visto</span>`
        : "";

    const conteudo = mensagem.conteudo?.trim() ?? "";
    const anexos = Array.isArray(mensagem.anexos) ? mensagem.anexos : [];

    const bloco = document.createElement("article");
    bloco.className = `mensagem ${ehMinha ? "minha" : "outra"}`;
    bloco.innerHTML = `
      <div class="mensagem-avatar" aria-hidden="true">
        ${escapar(iniciais(autor))}
      </div>
      <div class="mensagem-conteudo">
        <div class="mensagem-cabecalho">
          <span class="autor">${escapar(autor)}</span>
          <span class="hora">${formatarDataHora(mensagem.criadoEm)}${visto}</span>
        </div>
        ${
          conteudo
            ? `<div class="mensagem-corpo">${escapar(conteudo)}</div>`
            : ""
        }
        ${
          anexos.length
            ? '<div class="mensagem-anexos anexos-persistidos" data-anexos-mensagem></div>'
            : ''
        }
      </div>
    `;

    if (anexos.length) {
      window.ArquipAnexos.renderizarPersistidos(
        bloco.querySelector('[data-anexos-mensagem]'),
        anexos,
        api
      );
    }

    threadMensagens.appendChild(bloco);
  }

  const ultima = mensagens[mensagens.length - 1];
  ultimaChaveMensagem = ultima ? chaveMensagem(ultima) : null;
  ajustarRolagemAposRender({
    estavaNoFim,
    posicaoAnterior,
    chegouNova: ultimaChaveMensagem !== chaveAnterior && ultima != null,
    ultimaEhMinha: ultima != null && String(ultima.usuarioId) === String(usuarioLogado?.sub),
  });
}

function ajustarRolagemAposRender({ estavaNoFim, posicaoAnterior, chegouNova, ultimaEhMinha }) {
  if (!conversaRolagem) {
    return;
  }

  // Ao abrir o ticket: começa na mensagem mais recente, sem animação.
  if (primeiraRenderizacaoConversa) {
    primeiraRenderizacaoConversa = false;
    rolarConversaParaFim(false);
    return;
  }

  // Recarga sem novidade (ex.: atualização de status): fica onde estava.
  if (!chegouNova) {
    conversaRolagem.scrollTop = posicaoAnterior;
    return;
  }

  if (ROLAR_SEMPRE || estavaNoFim || ultimaEhMinha) {
    rolarConversaParaFim(true);
    return;
  }

  conversaRolagem.scrollTop = posicaoAnterior;
  mostrarAvisoNovasMensagens();
}

function estaNoFimDaConversa() {
  if (!conversaRolagem) {
    return true;
  }
  const { scrollHeight, scrollTop, clientHeight } = conversaRolagem;
  return scrollHeight - scrollTop - clientHeight <= DISTANCIA_FIM_PX;
}

function rolarConversaParaFim(suave) {
  if (!conversaRolagem) {
    return;
  }

  const reduzirMovimento = window.matchMedia?.(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  // Espera o layout das mensagens novas antes de medir a altura.
  requestAnimationFrame(() => {
    conversaRolagem.scrollTo({
      top: conversaRolagem.scrollHeight,
      behavior: suave && !reduzirMovimento ? "smooth" : "auto",
    });
  });

  esconderAvisoNovasMensagens();
}

function mostrarAvisoNovasMensagens() {
  if (btnNovasMensagens) {
    btnNovasMensagens.hidden = false;
  }
}

function esconderAvisoNovasMensagens() {
  if (btnNovasMensagens) {
    btnNovasMensagens.hidden = true;
  }
}

/** id quando o backend manda; senão, data + autor (estável entre recargas). */
function chaveMensagem(mensagem) {
  return mensagem.id ?? `${mensagem.criadoEm}|${mensagem.usuarioId}`;
}

/*
 * Ticket e mensagens carregam EM PARALELO. O texto do estado vazio depende
 * do ticket (assumido ou não), então esta função é chamada pelos dois lados
 * e só decide com o que já chegou.
 */
function atualizarEstadoConversa() {
  if (!estadoConversa) {
    return;
  }

  if (erroMensagens) {
    estadoConversa.hidden = false;
    estadoConversa.classList.add("erro");
    estadoConversa.innerHTML = estadoConversaHtml(
      "bi-exclamation-circle",
      "Não foi possível carregar a conversa.",
      "Recarregue a página para tentar novamente."
    );
    return;
  }

  estadoConversa.classList.remove("erro");

  if (mensagensAtuais === null) {
    estadoConversa.hidden = false;
    estadoConversa.innerHTML = estadoConversaHtml(
      "bi-chat-square",
      "Carregando conversa…",
      ""
    );
    return;
  }

  if (mensagensAtuais.length) {
    estadoConversa.hidden = true;
    return;
  }

  estadoConversa.hidden = false;
  estadoConversa.innerHTML = estadoConversaHtml(
    "bi-chat-square",
    "Nenhuma interação registrada",
    descricaoConversaVazia(ticketAtual)
  );
}

function descricaoConversaVazia(ticket) {
  if (!ticket) {
    return "";
  }
  if (ehFinalizado(ticket)) {
    return "O atendimento foi finalizado sem troca de mensagens.";
  }
  if (!temResponsavel(ticket)) {
    return "As mensagens serão liberadas assim que o operador assumir a responsabilidade.";
  }
  return "Envie a primeira mensagem para iniciar a conversa.";
}

function estadoConversaHtml(icone, titulo, descricao) {
  return `
    <span class="estado-conversa-icone" aria-hidden="true">
      <i class="bi ${icone}"></i>
    </span>
    <div>
      <strong>${escapar(titulo)}</strong>
      ${descricao ? `<p>${escapar(descricao)}</p>` : ""}
    </div>
  `;
}

function rotuloAutor(mensagem, ehMinha) {
  if (ehMinha) return "Você";
  if (mensagem.tipoRemetente === "servidor") return "Atendente";
  if (mensagem.tipoRemetente === "sistema") return "Sistema";
  return "Munícipe";
}

// ============================================================
// Anexos da resposta
// ============================================================
function configurarGerenciadorAnexos() {
  if (!window.ArquipAnexos) {
    throw new Error("Helper de anexos não carregado.");
  }

  gerenciadorAnexos =
    window.ArquipAnexos
      .criarGerenciadorSelecao({
        input: inputAnexos,
        lista: listaAnexosSelecionados,
        botaoAbrir: btnAnexar,
        erro: erroResposta,
        rotuloPronto: "Pronto para enviar",
        aoAlterar: atualizarBotaoEnviar,
      });
}

// ============================================================
// Compositor / estado operacional
// ============================================================
function configurarResposta(ticket) {
  const motivo = motivoBloqueioResposta(ticket);

  if (motivo) {
    travarCompositor(motivo);
  } else {
    liberarCompositor(ticket);
  }

  atualizarBarraAssumir(ticket);
}

/**
 * Retorna o motivo do bloqueio, ou null se o usuário pode responder.
 * Mesma ordem de decisão da versão anterior.
 */
function motivoBloqueioResposta(ticket) {
  if (ticket.status === "encerrado") {
    return "Atendimento encerrado. As mensagens permanecem no histórico.";
  }
  if (ticket.status === "cancelado") {
    return "Este chamado foi cancelado antes do atendimento.";
  }
  if (ticket.status === "em_analise") {
    return "Chamado em análise para definição do núcleo responsável.";
  }
  if (!temResponsavel(ticket)) {
    return ehEquipe() && ticket.status === "aberto"
      ? "Assuma o atendimento para responder ao solicitante"
      : "O chamado aguarda um atendente responsável.";
  }

  /*
   * A visualização é mais ampla que a participação.
   * Um colega do núcleo pode estudar o ticket, mas só
   * requerente, atendente responsável e admin respondem.
   */
  if (!podeResponderNaTela(ticket)) {
    return "Somente o solicitante e o responsável atual podem responder.";
  }

  return null;
}

function travarCompositor(motivo) {
  areaResponder.classList.add("bloqueado");
  compositorTravaTexto.textContent = motivo;
  campoResposta.disabled = true;
  campoResposta.placeholder = placeholderResposta(ticketAtual);
  atualizarBotaoEnviar();
}

function liberarCompositor(ticket) {
  areaResponder.classList.remove("bloqueado");
  compositorTravaTexto.textContent = "";
  campoResposta.disabled = false;
  campoResposta.placeholder = placeholderResposta(ticket);
  atualizarBotaoEnviar();
}

function placeholderResposta(ticket) {
  if (ticket && ehEquipe() && !souDono(ticket) && ticket.usuario?.nome) {
    return `Escreva uma resposta para ${ticket.usuario.nome}…`;
  }
  return "Escreva sua resposta…";
}

/** Fonte única da verdade para o botão: nunca reabilita um compositor travado. */
function atualizarBotaoEnviar() {
  if (!btnResponder) {
    return;
  }

  const estadoAnexos =
    gerenciadorAnexos
      ?.estado();

  const temTexto =
    campoResposta.value
      .trim()
      .length > 0;

  const temAnexos =
    estadoAnexos
      ?.temAnexos ?? false;

  btnResponder.disabled =
    enviandoResposta ||
    campoResposta.disabled ||
    Boolean(
      estadoAnexos
        ?.bloqueiaEnvio
    ) ||
    (!temTexto && !temAnexos);

  gerenciadorAnexos
    ?.definirHabilitado(
      !enviandoResposta &&
      !campoResposta.disabled
    );

  if (btnResponderTexto) {
    btnResponderTexto.textContent =
      enviandoResposta
        ? "Enviando…"
        : estadoAnexos?.preparando
          ? "Preparando anexos…"
          : "Enviar Resposta";
  }
}

async function responder() {
  if (campoResposta.disabled || enviandoResposta) {
    return;
  }

  const conteudo = campoResposta.value.trim();
  const estadoAnexos = gerenciadorAnexos?.estado();

  if (estadoAnexos?.preparando) {
    erroResposta.textContent =
      "Aguarde os anexos terminarem de ser preparados.";
    return;
  }

  if (estadoAnexos?.comErro) {
    erroResposta.textContent =
      "Remova ou substitua os anexos inválidos antes de enviar.";
    return;
  }

  const arquivos = gerenciadorAnexos?.arquivos() ?? [];

  if (!conteudo && !arquivos.length) {
    return;
  }

  erroResposta.textContent = "";
  enviandoResposta = true;
  atualizarBotaoEnviar();

  try {
    if (arquivos.length) {
      const formulario = new FormData();
      formulario.append("conteudo", conteudo);

      arquivos.forEach((arquivo) => {
        formulario.append(
          "anexos",
          arquivo,
          arquivo.name
        );
      });

      gerenciadorAnexos?.marcarEnvioIniciado();

      await api.postForm(
        `/tickets/${ticketId}/respostas`,
        formulario,
        {
          onProgresso: ({ proporcao }) =>
            gerenciadorAnexos?.atualizarProgresso(proporcao),
        }
      );
    } else {
      await api.post(`/tickets/${ticketId}/respostas`, { conteudo });
    }

    campoResposta.value = "";
    gerenciadorAnexos?.limpar();

    await Promise.all([carregarMensagens(), carregarTicket()]);
  } catch (err) {
    gerenciadorAnexos?.restaurarAposFalha();

    erroResposta.textContent =
      err?.message || "Não foi possível enviar a resposta.";
  } finally {
    enviandoResposta = false;
    atualizarBotaoEnviar();
  }
}

// ============================================================
// Barra "assumir atendimento"
// ============================================================
function atualizarBarraAssumir(ticket) {
  if (!ticketBarraAssumir) {
    return;
  }

  ticketBarraAssumir.hidden = !(
    ehEquipe() &&
    ticket.status === "aberto" &&
    !temResponsavel(ticket)
  );
}

async function assumirDaqui() {
  btnAssumirTicket.disabled = true;
  btnTransferirTicket.disabled = true;

  try {
    await api.patch(`/tickets/${ticketId}/assumir`);

    // Atualiza esta própria tela sem reload; o Socket atualiza os outros navegadores.
    await carregarTicket();

    /*
     * Antes de assumir, este servidor podia VER o ticket, mas não participava
     * da sala restrita ticket-<id>. Pedimos ao tempoReal.js para entrar agora.
     */
    document.dispatchEvent(
      new CustomEvent("arquip:reentrar-ticket", {
        detail: { ticketId },
      })
    );
  } catch (err) {
    if (err?.status === 409) {
      alert("Este atendimento já foi assumido por outro atendente.");
      await carregarTicket();
    } else {
      alert(err?.message || "Não foi possível assumir.");
    }
  } finally {
    btnAssumirTicket.disabled = false;
    btnTransferirTicket.disabled = false;
  }
}

/*
 * Transferência é poder de CHEFE (titular/suplente com afastamento ativo).
 * A tela ainda não sabe se o usuário é chefe deste núcleo nem tem o modal
 * de destino, então publicamos um evento cancelável: quem implementar o
 * fluxo escuta "arquip:transferir-ticket" e chama preventDefault().
 */
function solicitarTransferencia() {
  const evento = new CustomEvent("arquip:transferir-ticket", {
    cancelable: true,
    detail: {
      ticketId,
      nucleoId: ticketAtual?.nucleo?.id ?? ticketAtual?.nucleoId ?? null,
    },
  });

  const ninguemTratou = document.dispatchEvent(evento);

  if (ninguemTratou) {
    alert("A transferência de tickets ainda não está disponível nesta tela.");
  }
}

// ============================================================
// Atualizações vindas do Socket
// ============================================================
function receberTicketAtualizado(evento) {
  const atualizado = evento?.detail;

  if (!atualizado?.id || Number(atualizado.id) !== ticketId) {
    return;
  }

  // Preserva campos que o payload enxuto do Socket não repete (referências, descrição).
  ticketAtual = { ...ticketAtual, ...atualizado };
  aplicarTicket(ticketAtual);

  // Atualiza o status imediatamente, mas deixa a leitura formal sob demanda.
  if (
    evento.type === "arquip:ticket-respondido" ||
    evento.type === "arquip:ticket-retomado"
  ) {
    versaoAtualizacaoAssincrona += 1;
    if (btnAtualizarConversa) btnAtualizarConversa.hidden = false;
  }
}

function esconderAvisoAtualizacaoConversa() {
  if (btnAtualizarConversa) btnAtualizarConversa.hidden = true;
}

function publicarContextoTicket(ticket) {
  document.dispatchEvent(
    new CustomEvent("arquip:ticket-contexto", {
      detail: {
        id: ticket.id,
        status: ticket.status,
        usuarioId: ticket.usuarioId ?? ticket.usuario?.id ?? null,
        servidorId: ticket.servidorId ?? ticket.servidor?.id ?? null,
        servidorUsuarioId: ticket.servidor?.usuario?.id ?? null,
      },
    })
  );
}

// ============================================================
// Regras de leitura do ticket
// ============================================================
function ehEquipe() {
  return (
    usuarioLogado?.nivel === "servidor" || usuarioLogado?.nivel === "admin"
  );
}

function ehFinalizado(ticket) {
  return ticket.status === "encerrado" || ticket.status === "cancelado";
}

/** Payloads do Socket podem vir só com `servidor` ou só com `servidorId`. */
function temResponsavel(ticket) {
  return (ticket.servidorId ?? ticket.servidor?.id ?? null) != null;
}

function souResponsavel(ticket) {
  return ticket.servidor?.usuario?.id === usuarioLogado?.sub;
}

function souDono(ticket) {
  return ticket.usuario?.id === usuarioLogado?.sub;
}

function podeResponderNaTela(ticket) {
  return (
    souDono(ticket) ||
    souResponsavel(ticket) ||
    usuarioLogado?.nivel === "admin"
  );
}

// ============================================================
// Utilitários
// ============================================================
function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

function escaparAtributo(texto) {
  return String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function iniciais(nome = "") {
  const partes = String(nome).trim().split(/\s+/).filter(Boolean);
  if (!partes.length) {
    return "—";
  }
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (primeira + ultima).toUpperCase();
}

function formatarData(iso) {
  if (!iso) {
    return "—";
  }
  return new Date(iso).toLocaleDateString("pt-BR");
}

function formatarDataHora(iso) {
  if (!iso) {
    return "";
  }
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function rotuloStatus(status) {
  return STATUS_ROTULO[status] ?? status ?? "—";
}

function classeStatus(status) {
  return STATUS_CLASSE[status] ?? "ticket-selo-cinza";
}

// Por último: tudo acima (inclusive as constantes) já existe.
iniciar();
