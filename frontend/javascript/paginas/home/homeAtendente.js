// Home do Atendente — fila operacional + esteira exclusiva de análise.
if (!protegerPagina()) {
  throw new Error("redirecionando para login");
}

if (typeof Autorizar === "function") {
  Autorizar("servidor", "admin");
}

// ============================================================
// Constantes (no topo: nada pode cair em TDZ)
// ============================================================
const UM_DIA_MS = 86400000;

/*
 * A esteira "Em análise" é uma fila separada.
 * Portanto em_analise NÃO pertence a nenhum filtro da tabela central.
 */
const GRUPOS_STATUS = {
  "": null,
  andamento: ["aberto", "em_atendimento", "respondido", "pendente"],
  encerrado: ["encerrado"],
};

const STATUS_ROTULO = {
  aberto: "Aberto",
  em_atendimento: "Em atendimento",
  respondido: "Respondido",
  pendente: "Pendente",
  encerrado: "Encerrado",
  cancelado: "Cancelado",
};

// Classes mantidas: o listagem.css (compartilhado) depende delas.
const STATUS_CLASSE = {
  aberto: "badge-azul",
  em_atendimento: "badge-ambar",
  respondido: "badge-verde",
  pendente: "badge-ambar",
  encerrado: "badge-cinza",
  cancelado: "badge-cinza",
};

// ============================================================
// Elementos
// ============================================================
const listaTickets = document.getElementById("listaTickets");
const estadoVazio = document.getElementById("estadoVazio");
const estadoCarregando = document.getElementById("estadoCarregando");
const chips = document.querySelectorAll(".chip");
const selectDisponibilidade = document.getElementById("disponibilidade");
const filaLegenda = document.getElementById("filaLegenda");

// ============================================================
// Estado
// ============================================================
let statusFiltro = "";
let visaoSidebar = "";
const VISOES_SIDEBAR = new Set(['', 'andamento', 'encerrado', 'meus', 'fila', 'respondido', 'pendente']);
let cicloFiltro = "";
let termoBusca = "";
let todosTickets = [];
let meuServidorId = null;
let carregandoTickets = true;
let disponibilidadeAtual = selectDisponibilidade?.value ?? "disponivel";

// Busca do header filtra ao vivo somente a área central.
window.buscarNaHome = function (termo) {
  termoBusca = termo ?? "";
  aplicarFiltro();
};

document.addEventListener("arquip:ticket-criado", sincronizarTicketRealtime);
document.addEventListener("arquip:ticket-assumido", sincronizarTicketRealtime);

// ============================================================
// Inicialização
// ============================================================
async function iniciar() {
  const visaoInicial = new URLSearchParams(location.search).get('visao') || '';
  visaoSidebar = VISOES_SIDEBAR.has(visaoInicial) ? visaoInicial : '';
  statusFiltro = ['andamento', 'encerrado'].includes(visaoSidebar) ? visaoSidebar : '';
  const buscaInicial = new URLSearchParams(location.search).get("busca");

  if (buscaInicial) {
    termoBusca = buscaInicial;
    const campoHeader = document.getElementById("campoBuscaGlobal");
    if (campoHeader) {
      campoHeader.value = buscaInicial;
    }
  }

  await carregarPerfil();
  await carregarTickets();
  ligarEventos();
}

// ============================================================
// Dados
// ============================================================
async function carregarPerfil() {
  try {
    const eu = await api.get("/servidores/eu");
    meuServidorId = eu.id;

    if (selectDisponibilidade) {
      selectDisponibilidade.value = eu.disponibilidade ?? "disponivel";
      disponibilidadeAtual = selectDisponibilidade.value;
      atualizarIndicadorDisponibilidade();
    }
  } catch {
    /*
     * A home continua utilizável, mas sem o id do servidor não há como
     * salvar a disponibilidade: travamos o select em vez de fingir que mudou.
     */
    if (selectDisponibilidade) {
      selectDisponibilidade.disabled = true;
      selectDisponibilidade.title = "Não foi possível carregar sua disponibilidade.";
    }
  }
}

async function carregarTickets() {
  carregandoTickets = true;
  estadoCarregando.textContent = "Carregando fila…";
  estadoCarregando.classList.remove("erro");
  estadoCarregando.hidden = false;
  estadoVazio.hidden = true;
  listaTickets.innerHTML = "";

  try {
    todosTickets = await api.get("/tickets/painel");
    carregandoTickets = false;
    estadoCarregando.hidden = true;
    atualizarVisao();
  } catch {
    carregandoTickets = false;
    // Antes o finally escondia esta mensagem logo depois de escrevê-la.
    estadoCarregando.textContent = "Não foi possível carregar a fila.";
    estadoCarregando.classList.add("erro");
    estadoCarregando.hidden = false;
  }
}

/*
 * Regra central da página:
 * em_analise     -> esteira direita
 * qualquer outro -> tabela central
 */
function obterTicketsEmAnalise() {
  return todosTickets.filter((ticket) => ticket.status === "em_analise");
}

function obterTicketsDoCentro() {
  return todosTickets.filter((ticket) => ticket.status !== "em_analise");
}

function atualizarVisao() {
  const centro = obterTicketsDoCentro();
  renderizarResumo(centro);
  renderizarFila(obterTicketsEmAnalise());
  aplicarFiltro();
}

// ============================================================
// Filtragem central
// ============================================================
function aplicarFiltro() {
  // A busca do header pode disparar antes dos dados chegarem.
  if (carregandoTickets) {
    return;
  }

  const termo = termoBusca.trim().toLowerCase();
  const grupo = GRUPOS_STATUS[statusFiltro] ?? null;

  let lista = obterTicketsDoCentro();

  /*
   * Encerrados são históricos: ficam fora da visão operacional padrão
   * e só aparecem quando o filtro "Encerrados" é selecionado.
   */
  if (visaoSidebar === 'meus') {
    // Nunca listar como "meu" sem confirmar a identidade operacional.
    lista = meuServidorId == null ? [] : lista.filter(
      (ticket) => Number(ticket.servidorId) === Number(meuServidorId)
    );
  } else if (visaoSidebar === 'fila') {
    lista = lista.filter((ticket) => ticket.status === 'aberto' && ticket.servidorId == null);
  } else if (visaoSidebar === 'pendente' || visaoSidebar === 'respondido') {
    lista = lista.filter((ticket) => ticket.status === visaoSidebar);
  } else if (statusFiltro === "encerrado") {
    lista = lista.filter((ticket) => ticket.status === "encerrado");
  } else if (grupo) {
    lista = lista.filter((ticket) => grupo.includes(ticket.status));
  } else {
    lista = lista.filter((ticket) => ticket.status !== "encerrado");
  }

  lista = lista.filter(passaCiclo);

  if (termo) {
    lista = lista.filter(
      (ticket) =>
        (ticket.titulo ?? "").toLowerCase().includes(termo) ||
        (ticket.assunto?.nome ?? "").toLowerCase().includes(termo)
    );
  }

  renderizarTickets(lista);
}

function diasDesde(iso) {
  return (Date.now() - new Date(iso).getTime()) / UM_DIA_MS;
}

function passaCiclo(ticket) {
  if (!cicloFiltro) {
    return true;
  }

  const dias = diasDesde(ticket.criadoEm);

  // A análise não chega aqui: "Novo" = encaminhado e ainda recente.
  if (cicloFiltro === "novo") {
    return dias <= 7;
  }

  if (cicloFiltro === "atribuido") {
    return ticket.servidorId != null;
  }

  if (cicloFiltro === "abandonado") {
    return ticket.status === "aberto" && ticket.servidorId == null && dias > 7;
  }

  return true;
}

function definirFiltro(chave) {
  statusFiltro = chave;
  visaoSidebar = chave;
  const url = new URL(window.location.href);
  if (chave) url.searchParams.set('visao', chave);
  else url.searchParams.delete('visao');
  history.replaceState(history.state, '', url);
  document.dispatchEvent(new Event('arquip:sidebar-atualizar'));

  document.querySelectorAll(".resumo-card").forEach((card) => {
    const ativo = card.dataset.filtro === chave;
    card.classList.toggle("ativo", ativo);
    card.setAttribute("aria-pressed", String(ativo));
  });

  aplicarFiltro();
}

function definirCiclo(ciclo) {
  cicloFiltro = cicloFiltro === ciclo ? "" : ciclo;

  chips.forEach((chip) => {
    const ativo = chip.dataset.ciclo === cicloFiltro;
    chip.classList.toggle("ativo", ativo);
    chip.setAttribute("aria-pressed", String(ativo));
  });

  aplicarFiltro();
}

// ============================================================
// Resumo central
// ============================================================
function renderizarResumo(tickets) {
  const cont = document.getElementById("resumoTickets");
  if (!cont) {
    return;
  }

  const emAndamento = GRUPOS_STATUS.andamento;

  // "Em análise" saiu daqui de propósito: a contagem vive na esteira direita.
  const cards = [
    {
      rotulo: "Atendimentos",
      filtro: "",
      valor: tickets.filter((ticket) => ticket.status !== "encerrado").length,
      cor: "azul",
      icone: "bi-folder2-open",
    },
    {
      rotulo: "Em andamento",
      filtro: "andamento",
      valor: tickets.filter((ticket) => emAndamento.includes(ticket.status)).length,
      cor: "ambar",
      icone: "bi-chat-dots",
    },
    {
      rotulo: "Encerrados",
      filtro: "encerrado",
      valor: tickets.filter((ticket) => ticket.status === "encerrado").length,
      cor: "verde",
      icone: "bi-check-circle",
    },
  ];

  cont.innerHTML = cards
    .map((card) => {
      const ativo = statusFiltro === card.filtro;
      return `
        <button
          type="button"
          class="resumo-card resumo-${card.cor} ${ativo ? "ativo" : ""}"
          data-filtro="${card.filtro}"
          aria-pressed="${ativo}"
        >
          <span class="resumo-icone" aria-hidden="true">
            <i class="bi ${card.icone}"></i>
          </span>
          <span class="resumo-texto">
            <span class="resumo-valor">${card.valor}</span>
            <span class="resumo-rotulo">${card.rotulo}</span>
          </span>
        </button>
      `;
    })
    .join("");

  cont.querySelectorAll(".resumo-card").forEach((card) =>
    card.addEventListener("click", () => definirFiltro(card.dataset.filtro))
  );
}

// ============================================================
// Tabela central
// ============================================================
function renderizarTickets(tickets) {
  const eu = typeof usuarioAtual === "function" ? usuarioAtual() : null;

  listaTickets.innerHTML = "";

  if (tickets.length === 0) {
    estadoVazio.hidden = false;
    return;
  }

  estadoVazio.hidden = true;

  for (const ticket of tickets) {
    const souDono = eu && ticket.usuarioId === eu.sub;
    const souAtendente = eu && ticket.servidor?.usuario?.id === eu.sub;
    const vez = vezDoTicket(ticket, souAtendente);

    const requerente = souDono
      ? `<span class="pessoa-voce pessoa-dono">Você</span>`
      : escapar(ticket.usuario?.nome ?? "—");

    const atendente = ticket.servidor
      ? souAtendente
        ? `<span class="pessoa-voce pessoa-atendente">Você</span>`
        : escapar(ticket.servidor?.usuario?.nome ?? "—")
      : `<span class="sem-valor">—</span>`;

    const podeAssumir = ticket.status === "aberto" && ticket.servidorId == null;

    const acao = podeAssumir
      ? `<button type="button" class="btn-assumir">Assumir</button>`
      : `
        <button
          type="button"
          class="btn-acao"
          title="Abrir atendimento"
          aria-label="Abrir atendimento #${ticket.id}"
        >
          <i class="bi bi-eye" aria-hidden="true"></i>
          <span class="btn-acao-texto" aria-hidden="true">Abrir atendimento</span>
        </button>
      `;

    const assunto = escapar(ticket.assunto?.nome ?? "—");

    const tr = document.createElement("tr");
    tr.setAttribute("role", "row");
    tr.dataset.ticketId = String(ticket.id);
    tr.className = `linha-ticket ${classeVisualTicket(ticket)}`;

    /*
     * data-rotulo alimenta o ::before do modo card (tela estreita).
     * O .titulo-assunto só aparece quando a coluna Assunto é escondida.
     */
    tr.innerHTML = `
      <td class="col-id" role="cell">#${ticket.id}</td>

      <td class="col-titulo" role="cell">
        <strong>${escapar(ticket.titulo)}</strong>
        <span class="titulo-assunto">${assunto}</span>
        ${
          vez
            ? `
              <span class="ticket-vez ${vez.classe}">
                <i class="bi ${vez.icone}" aria-hidden="true"></i>
                ${vez.texto}
              </span>
            `
            : ""
        }
      </td>

      <td class="col-assunto" role="cell" data-rotulo="Assunto">${assunto}</td>
      <td class="col-pessoa col-requerente" role="cell" data-rotulo="Requerente">${requerente}</td>
      <td class="col-pessoa col-atendente" role="cell" data-rotulo="Atendente">${atendente}</td>

      <td class="col-status" role="cell">
        <span class="badge ${classeStatus(ticket.status)}">
          ${rotuloStatus(ticket.status)}
        </span>
      </td>

      <td class="col-data" role="cell" data-rotulo="Data">${formatarData(ticket.criadoEm)}</td>
      <td class="col-acoes" role="cell">${acao}</td>
    `;

    if (podeAssumir) {
      tr.querySelector(".btn-assumir")?.addEventListener("click", (evento) => {
        evento.stopPropagation();
        assumir(ticket.id, evento.currentTarget);
      });
    }

    // O botão de olho não tem handler próprio: o clique sobe até a linha.
    tr.addEventListener("click", () => abrirTicket(ticket.id));

    listaTickets.appendChild(tr);
  }
}

// ============================================================
// Esteira exclusiva de análise
// ============================================================
function renderizarFila(tickets) {
  const cont = document.getElementById("filaCards");
  const vazio = document.getElementById("filaVazia");

  if (!cont) {
    return;
  }

  cont.innerHTML = "";
  atualizarLegendaFila(tickets.length);

  if (tickets.length === 0) {
    if (vazio) vazio.hidden = false;
    return;
  }

  if (vazio) vazio.hidden = true;

  for (const ticket of tickets) {
    const card = document.createElement("div");
    card.dataset.ticketId = String(ticket.id);
    card.className = "fila-card";
    card.innerHTML = `
      <strong>${escapar(ticket.titulo)}</strong>
      <span class="fila-card-meta">
        ${escapar(ticket.usuario?.nome ?? "—")} · ${formatarData(ticket.criadoEm)}
      </span>
    `;
    card.addEventListener("click", () => abrirTicket(ticket.id));
    cont.appendChild(card);
  }
}

function atualizarLegendaFila(quantidade) {
  if (!filaLegenda) {
    return;
  }

  if (quantidade === 0) {
    filaLegenda.textContent = "Aguardando triagem";
    return;
  }

  filaLegenda.textContent =
    quantidade === 1 ? "1 aguardando triagem" : `${quantidade} aguardando triagem`;
}

// ============================================================
// Ações
// ============================================================
async function assumir(id, botao) {
  // Evita duplo clique disparando dois PATCH.
  if (botao) {
    botao.disabled = true;
  }

  try {
    await api.patch(`/tickets/${id}/assumir`);
    window.location.href = window.arquipUrl(`/ticket?ticket=${id}`);
  } catch (err) {
    if (botao) {
      botao.disabled = false;
    }

    if (err?.status === 409) {
      alert("Este atendimento já foi assumido por outro atendente.");
      carregarTickets();
    } else {
      alert(err?.message || "Não foi possível assumir.");
    }
  }
}

function abrirTicket(id) {
  window.location.href = window.arquipUrl(`/ticket?ticket=${id}`);
}

async function mudarDisponibilidade() {
  if (!meuServidorId || !selectDisponibilidade) {
    return;
  }

  const nova = selectDisponibilidade.value;
  atualizarIndicadorDisponibilidade();
  selectDisponibilidade.disabled = true;

  try {
    await api.patch(`/servidores/${meuServidorId}/disponibilidade`, {
      disponibilidade: nova,
    });
    disponibilidadeAtual = nova;
  } catch {
    // Volta ao valor real: a tela não pode afirmar um status que não foi salvo.
    selectDisponibilidade.value = disponibilidadeAtual;
    atualizarIndicadorDisponibilidade();
    alert("Não foi possível atualizar a disponibilidade.");
  } finally {
    selectDisponibilidade.disabled = false;
  }
}

/** O ponto colorido é um elemento irmão do <select>, guiado por data-estado. */
function atualizarIndicadorDisponibilidade() {
  const rotulo = selectDisponibilidade?.closest(".disponibilidade");
  if (rotulo) {
    rotulo.dataset.estado = selectDisponibilidade.value;
  }
}

// ============================================================
// Sinais visuais
// ============================================================
function vezDoTicket(ticket, souAtendente) {
  if (ticket.status === "respondido") {
    return {
      texto: "Aguardando cidadão",
      classe: "vez-atendente",
      icone: "bi-clock",
    };
  }

  if (ticket.status === "em_atendimento") {
    // "Sua vez" só faz sentido para o responsável; os colegas veem de quem é a bola.
    return souAtendente
      ? { texto: "Sua vez de responder", classe: "vez-voce", icone: "bi-reply" }
      : { texto: "Com o atendente", classe: "vez-atendente", icone: "bi-reply" };
  }

  return null;
}

function classeVisualTicket(ticket) {
  if (ticket.servidorId != null) {
    return "ticket-atribuido";
  }
  return diasDesde(ticket.criadoEm) <= 3 ? "ticket-novo" : "";
}

// ============================================================
// Sincronização em tempo real
// ============================================================
function sincronizarTicketRealtime(evento) {
  const ticket = evento?.detail;
  if (!ticket?.id) {
    return;
  }

  const indice = todosTickets.findIndex((item) => item.id === ticket.id);

  if (indice === -1) {
    todosTickets.push(ticket);
  } else {
    todosTickets[indice] = { ...todosTickets[indice], ...ticket };
  }

  atualizarVisao();
  requestAnimationFrame(() => animarTicketRealtime(ticket.id));
}

function animarTicketRealtime(ticketId) {
  const elemento = document.querySelector(`[data-ticket-id="${ticketId}"]`);
  if (!elemento) {
    return;
  }

  elemento.classList.add("ticket-brotando");
  setTimeout(() => elemento.classList.remove("ticket-brotando"), 900);
}

// ============================================================
// Eventos
// ============================================================
function ligarEventos() {
  chips.forEach((chip) =>
    chip.addEventListener("click", () => definirCiclo(chip.dataset.ciclo))
  );

  selectDisponibilidade?.addEventListener("change", mudarDisponibilidade);
}

// ============================================================
// Utilitários
// ============================================================
function escapar(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}

function formatarData(iso) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR") : "";
}

function rotuloStatus(status) {
  return STATUS_ROTULO[status] ?? status;
}

function classeStatus(status) {
  return STATUS_CLASSE[status] ?? "badge-cinza";
}

// Por último: tudo acima já existe.
iniciar();