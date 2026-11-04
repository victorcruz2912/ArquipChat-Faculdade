if (!protegerPagina()) {
  throw new Error(
    "redirecionando para login"
  );
}

const estado = {
  assuntos: [],
  catalogoReferencias: {},
  assuntoSelecionado: null,
};

let enviandoTicket = false;
let gerenciadorAnexos = null;

const PRIORIDADE_ROTULO = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};

const PRIORIDADE_CLASSE = {
  baixa: "badge-cinza",
  media: "badge-azul",
  alta: "badge-ambar",
  urgente: "badge-ambar",
};

const form =
  document.getElementById(
    "formNovoTicket"
  );

const assuntoSelect =
  document.getElementById(
    "assuntoTicket"
  );

const numeroExternoInput =
  document.getElementById(
    "numeroExterno"
  );

const btnEnviarTicket =
  document.getElementById(
    "btnEnviarTicket"
  );

const btnAnexarTicket =
  document.getElementById(
    "btnAnexarTicket"
  );

const inputAnexosTicket =
  document.getElementById(
    "inputAnexosTicket"
  );

const listaAnexosTicket =
  document.getElementById(
    "listaAnexosTicket"
  );

const erroNovoTicket =
  document.getElementById(
    "erroNovoTicket"
  );

iniciar();

async function iniciar() {
  preencherSolicitante();
  configurarAnexos();
  registrarEventos();
  atualizarEstadoEnvio();

  try {
    const [
      assuntos,
      catalogo,
    ] =
      await Promise.all([
        api.get("/assuntos"),
        api.get(
          "/referencias-externas/catalogo"
        ),
      ]);

    estado.assuntos =
      assuntos;

    estado.catalogoReferencias =
      catalogo;

    renderizarAssuntos();
  } catch (erro) {
    mostrarErro(
      erro?.message ||
      "Não foi possível carregar os dados para abertura do chamado."
    );
  }
}

function preencherSolicitante() {
  const perfil =
    typeof perfilSalvo ===
      "function"
      ? perfilSalvo()
      : null;

  const token =
    typeof usuarioAtual ===
      "function"
      ? usuarioAtual()
      : null;

  const nome =
    perfil?.nome ||
    `Usuário #${token?.sub ?? "—"}`;

  const email =
    perfil?.email ?? "";

  setTexto(
    "solicitanteNome",
    nome
  );

  setTexto(
    "solicitanteEmail",
    email
  );

  setTexto(
    "solicitanteAvatar",
    iniciais(nome)
  );
}

function registrarEventos() {
  assuntoSelect?.addEventListener(
    "change",
    selecionarAssunto
  );

  numeroExternoInput
    ?.addEventListener(
      "input",
      atualizarReferencia
    );

  document
    .getElementById(
      "tituloTicket"
    )
    ?.addEventListener(
      "input",
      atualizarContadores
    );

  document
    .getElementById(
      "descricaoTicket"
    )
    ?.addEventListener(
      "input",
      atualizarContadores
    );

  form?.addEventListener(
    "submit",
    enviarTicket
  );
}

function configurarAnexos() {
  if (!window.ArquipAnexos) {
    throw new Error(
      "Helper de anexos não carregado."
    );
  }

  gerenciadorAnexos =
    window.ArquipAnexos
      .criarGerenciadorSelecao({
        input:
          inputAnexosTicket,

        lista:
          listaAnexosTicket,

        botaoAbrir:
          btnAnexarTicket,

        erro:
          erroNovoTicket,

        rotuloPronto:
          "Pronto para abrir o chamado",

        aoAlterar:
          () => {
            atualizarResumoAnexos();
            atualizarEstadoEnvio();
          },
      });
}

function atualizarResumoAnexos() {
  const quantidade =
    gerenciadorAnexos
      ?.estado()
      .quantidade ?? 0;

  setTexto(
    "resumoAnexos",
    quantidade === 0
      ? "Nenhum anexo"
      : quantidade === 1
        ? "1 documento"
        : `${quantidade} documentos`
  );
}

function atualizarEstadoEnvio() {
  if (!btnEnviarTicket) {
    return;
  }

  const estadoAnexos =
    gerenciadorAnexos
      ?.estado();

  btnEnviarTicket.disabled =
    enviandoTicket ||
    Boolean(
      estadoAnexos
        ?.bloqueiaEnvio
    );

  gerenciadorAnexos
    ?.definirHabilitado(
      !enviandoTicket
    );
}

function renderizarAssuntos() {
  if (!assuntoSelect) {
    return;
  }

  assuntoSelect.innerHTML = `
    <option value="">
      Selecione o assunto…
    </option>
  `;

  for (
    const assunto of
    estado.assuntos
  ) {
    const option =
      document.createElement(
        "option"
      );

    option.value =
      String(assunto.id);

    option.textContent =
      assunto.nome;

    assuntoSelect.appendChild(
      option
    );
  }
}

function selecionarAssunto() {
  const id =
    Number(
      assuntoSelect?.value
    );

  estado.assuntoSelecionado =
    estado.assuntos.find(
      (assunto) =>
        assunto.id === id
    ) ?? null;

  renderizarEncaminhamento();
  renderizarReferencia();
  atualizarResumo();
  limparErro();
}

function renderizarEncaminhamento() {
  const card =
    document.getElementById(
      "encaminhamentoCard"
    );

  const assunto =
    estado.assuntoSelecionado;

  if (!card) {
    return;
  }

  if (!assunto) {
    card.hidden = true;
    return;
  }

  card.hidden = false;

  if (
    assunto.nucleo?.ativo
  ) {
    setTexto(
      "encaminhamentoTitulo",
      `${assunto.nucleo.sigla} — ${assunto.nucleo.nome}`
    );

    setTexto(
      "encaminhamentoTexto",
      "O chamado será enviado diretamente à fila deste núcleo."
    );
  } else {
    setTexto(
      "encaminhamentoTitulo",
      "Análise inicial"
    );

    setTexto(
      "encaminhamentoTexto",
      "O chamado será analisado antes de ser encaminhado para uma equipe."
    );
  }

  const prioridade =
    assunto.prioridadePadrao ??
    "media";

  const badge =
    document.getElementById(
      "prioridadeAssunto"
    );

  if (badge) {
    badge.textContent =
      PRIORIDADE_ROTULO[
        prioridade
      ] ?? prioridade;

    badge.className =
      `badge ${
        PRIORIDADE_CLASSE[
          prioridade
        ] ?? "badge-cinza"
      }`;
  }
}

function renderizarReferencia() {
  const bloco =
    document.getElementById(
      "blocoReferenciaExterna"
    );

  const assunto =
    estado.assuntoSelecionado;

  if (!bloco) {
    return;
  }

  const sistema =
    assunto?.sistemaExterno;

  if (!sistema) {
    bloco.hidden = true;

    if (numeroExternoInput) {
      numeroExternoInput.value =
        "";

      numeroExternoInput.required =
        false;
    }

    limparFeedbackReferencia();
    return;
  }

  const config =
    estado.catalogoReferencias[
      sistema
    ];

  bloco.hidden = false;

  setTexto(
    "rotuloReferenciaExterna",
    `${
      config?.rotulo ??
      "Referência externa"
    } *`
  );

  setTexto(
    "ajudaReferenciaExterna",
    config?.mensagemFormato ||
    (
      config?.exemplo
        ? `Exemplo: ${config.exemplo}`
        : "Informe a referência relacionada a esta solicitação."
    )
  );

  if (numeroExternoInput) {
    numeroExternoInput.required =
      true;

    numeroExternoInput.placeholder =
      config?.placeholder ??
      "Informe a referência";
  }

  atualizarReferencia();
}

function atualizarReferencia() {
  const linha =
    document.getElementById(
      "resumoReferenciaLinha"
    );

  const assunto =
    estado.assuntoSelecionado;

  const sistema =
    assunto?.sistemaExterno;

  if (!linha || !sistema) {
    if (linha) {
      linha.hidden = true;
    }

    limparFeedbackReferencia();
    return;
  }

  linha.hidden = false;

  const config =
    estado.catalogoReferencias[
      sistema
    ];

  setTexto(
    "resumoReferenciaRotulo",
    config?.rotulo ??
    "Referência"
  );

  const valor =
    numeroExternoInput
      ?.value.trim() ?? "";

  setTexto(
    "resumoReferencia",
    valor || "Não informada"
  );

  /*
   * Validação final sempre acontece no backend.
   * No frontend fazemos só feedback rápido.
   */
  if (!valor) {
    limparFeedbackReferencia();
    return;
  }

  const feedback =
    document.getElementById(
      "feedbackReferencia"
    );

  if (!feedback) {
    return;
  }

  feedback.hidden = false;
  feedback.className =
    "referencia-feedback";

  /*
   * Como RegExp não atravessa JSON, reproduzimos somente
   * os dois formatos rígidos já documentados no catálogo.
   * Backend permanece como fonte da verdade.
   */
  let valido = true;

  if (sistema === "SEI") {
    valido =
      /^\d{4}\.\d{4}\/\d{7}-\d$/
        .test(valor);
  }

  if (sistema === "SIMPROC") {
    valido =
      /^\d{4}-\d\.\d{3}\.\d{3}-\d$/
        .test(valor);
  }

  feedback.classList.add(
    valido
      ? "valido"
      : "invalido"
  );

  feedback.textContent =
    valido
      ? "Formato reconhecido."
      : (
          config?.mensagemFormato ||
          "Confira o formato informado."
        );
}

function atualizarResumo() {
  const assunto =
    estado.assuntoSelecionado;

  setTexto(
    "resumoAssunto",
    assunto?.nome ??
    "Não selecionado"
  );

  setTexto(
    "resumoDestino",
    assunto?.nucleo?.ativo
      ? `${assunto.nucleo.sigla} — ${assunto.nucleo.nome}`
      : (
          assunto
            ? "Análise inicial"
            : "Será definido pelo assunto"
        )
  );

  setTexto(
    "resumoPrioridade",
    assunto
      ? (
          PRIORIDADE_ROTULO[
            assunto.prioridadePadrao
          ] ??
          assunto.prioridadePadrao
        )
      : "—"
  );
}

function atualizarContadores() {
  const titulo =
    document.getElementById(
      "tituloTicket"
    )?.value ?? "";

  const descricao =
    document.getElementById(
      "descricaoTicket"
    )?.value ?? "";

  setTexto(
    "contadorTitulo",
    String(titulo.length)
  );

  setTexto(
    "contadorDescricao",
    String(descricao.length)
  );
}

async function enviarTicket(
  evento
) {
  evento.preventDefault();
  limparErro();

  if (enviandoTicket) {
    return;
  }

  const estadoAnexos =
    gerenciadorAnexos
      ?.estado();

  if (
    estadoAnexos
      ?.preparando
  ) {
    mostrarErro(
      "Aguarde os documentos terminarem de ser preparados."
    );
    return;
  }

  if (
    estadoAnexos
      ?.comErro
  ) {
    mostrarErro(
      "Remova ou substitua os documentos inválidos antes de abrir o chamado."
    );
    return;
  }

  const assunto =
    estado.assuntoSelecionado;

  const titulo =
    document.getElementById(
      "tituloTicket"
    )?.value.trim();

  const descricao =
    document.getElementById(
      "descricaoTicket"
    )?.value.trim();

  if (!assunto) {
    mostrarErro(
      "Selecione um assunto."
    );
    assuntoSelect?.focus();
    return;
  }

  if (
    !titulo ||
    titulo.length < 3
  ) {
    mostrarErro(
      "Informe um título com pelo menos 3 caracteres."
    );

    document
      .getElementById(
        "tituloTicket"
      )
      ?.focus();

    return;
  }

  if (!descricao) {
    mostrarErro(
      "Descreva sua solicitação."
    );

    document
      .getElementById(
        "descricaoTicket"
      )
      ?.focus();

    return;
  }

  const corpo = {
    titulo,
    assuntoId:
      assunto.id,
    descricao,
  };

  if (
    assunto.sistemaExterno
  ) {
    const numeroExterno =
      numeroExternoInput
        ?.value.trim();

    if (!numeroExterno) {
      mostrarErro(
        "Informe a referência externa exigida por este assunto."
      );

      numeroExternoInput?.focus();
      return;
    }

    corpo.referenciaExterna = {
      numeroExterno,
    };
  }

  enviandoTicket = true;
  atualizarEstadoEnvio();

  if (btnEnviarTicket) {
    btnEnviarTicket.innerHTML = `
      <span
        class="spinner-border spinner-border-sm"
        aria-hidden="true"
      ></span>
      Enviando…
    `;
  }

  try {
    let ticket;

    const arquivos =
      gerenciadorAnexos
        ?.arquivos() ?? [];

    if (arquivos.length) {
      const formulario =
        new FormData();

      formulario.append(
        "titulo",
        corpo.titulo
      );

      formulario.append(
        "assuntoId",
        String(
          corpo.assuntoId
        )
      );

      formulario.append(
        "descricao",
        corpo.descricao
      );

      if (
        corpo.referenciaExterna
      ) {
        /*
         * multipart não possui objeto aninhado nativo.
         * Serializamos somente este pequeno objeto; o validator
         * do backend o reconstrói e valida com Zod.
         */
        formulario.append(
          "referenciaExterna",
          JSON.stringify(
            corpo.referenciaExterna
          )
        );
      }

      arquivos.forEach(
        (arquivo) => {
          formulario.append(
            "anexos",
            arquivo,
            arquivo.name
          );
        }
      );

      gerenciadorAnexos
        ?.marcarEnvioIniciado();

      ticket =
        await api.postForm(
          "/tickets",
          formulario,
          {
            onProgresso:
              ({ proporcao }) =>
                gerenciadorAnexos
                  ?.atualizarProgresso(
                    proporcao
                  ),
          }
        );

    } else {
      ticket =
        await api.post(
          "/tickets",
          corpo
        );
    }

    window.location.href =
      window.arquipUrl(
        `/ticket?ticket=${ticket.id}`
      );

  } catch (erro) {
    gerenciadorAnexos
      ?.restaurarAposFalha();

    mostrarErro(
      erro?.message ||
      "Não foi possível criar o chamado."
    );

    enviandoTicket = false;
    atualizarEstadoEnvio();

    if (btnEnviarTicket) {
      btnEnviarTicket.innerHTML = `
        <i class="bi bi-send"></i>
        Enviar chamado
      `;
    }
  }
}


function mostrarErro(
  mensagem
) {
  const erro =
    document.getElementById(
      "erroNovoTicket"
    );

  if (erro) {
    erro.textContent =
      mensagem;
  }
}

function limparErro() {
  mostrarErro("");
}

function limparFeedbackReferencia() {
  const feedback =
    document.getElementById(
      "feedbackReferencia"
    );

  if (!feedback) {
    return;
  }

  feedback.hidden = true;
  feedback.textContent = "";
  feedback.className =
    "referencia-feedback";
}

function setTexto(
  id,
  valor
) {
  const el =
    document.getElementById(id);

  if (el) {
    el.textContent =
      valor ?? "";
  }
}

function iniciais(nome) {
  const partes =
    String(nome)
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  if (!partes.length) {
    return "—";
  }

  return (
    (
      partes[0]?.[0] ??
      ""
    ) +
    (
      partes.length > 1
        ? partes[
            partes.length - 1
          ]?.[0] ?? ""
        : ""
    )
  ).toUpperCase();
}
