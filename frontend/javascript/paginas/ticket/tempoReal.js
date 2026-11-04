(function () {
  const params =
    new URLSearchParams(
      location.search
    );

  const ticketId =
    Number(
      params.get(
        "ticket"
      )
    );

  const acaoInicial =
    params.get(
      "acao"
    );

  if (!ticketId) return;

  const eu = usuarioAtual(); // de auth.js

  // Elementos
  const painel = document.getElementById("painelTempoReal");
  const aba = document.getElementById("abaTempoReal");
  const fechar = document.getElementById("fecharTempoReal");
  const trEstado = document.getElementById("trEstado");
  const trChat = document.getElementById("trChat");
  const trMensagens = document.getElementById("trMensagens");
  const trCampo = document.getElementById("trCampo");
  const trEnviar = document.getElementById("trEnviar");
  const trAnexar = document.getElementById("trAnexar");
  const trInputAnexos = document.getElementById("trInputAnexos");
  const trAnexosSelecionados = document.getElementById("trAnexosSelecionados");
  const trErroMensagem = document.getElementById("trErroMensagem");

  let sessaoStatus = null;
  let solicitadoPorMim = false;

  let sessaoExpiraEm = null;

  let contadorIntervalo = null;

  let solicitacaoEmEnvio = false;

  let conectado = false;
  let contextoTicket = null;
  let historicoDisponivel = false;
  let acessoSalaRevogado = false;

  let acaoTempoRealAplicada =
    false;

  let enviandoMensagem =
    false;

  const mensagensRenderizadas =
    new Set();

  const anexosHelper =
    window.ArquipAnexos;

  const gerenciadorAnexos =
    anexosHelper
      ?.criarGerenciadorSelecao?.({
        input:
          trInputAnexos,
        lista:
          trAnexosSelecionados,
        botaoAbrir:
          trAnexar,
        erro:
          trErroMensagem,
        rotuloPronto:
          "Pronto para enviar",
        aoAlterar:
          () =>
            atualizarCompositorTempoReal(),
      }) ?? null;

  if (!gerenciadorAnexos) {
    trAnexar?.setAttribute(
      "hidden",
      ""
    );
  }

  /*
   * Reutiliza a conexão global da aba.
   * Não existe mais io() próprio nesta feature.
   */
  const socket =
    window.ArquipSocket
      ?.obter?.();

  if (!socket) {
    console.warn(
      "Tempo real não iniciado: conexão Socket global indisponível."
    );

    return;
  }

  conectado =
    Boolean(
      socket.connected
    );

  socket.on(
    "connect",
    () => {
      conectado =
        true;

      tentarEntrarNoTicket();
      renderizarEstado();
    }
  );

  socket.on(
    "disconnect",
    () => {
      conectado =
        false;

      // Não descarta pedidos ainda não confirmados: na reconexão,
      // consultar_tempo_real recuperará o estado persistido.
      renderizarEstado();
    }
  );

  function possoUsarTempoReal() {
    if (!contextoTicket) {
      return false;
    }

    const statusPermitido =
      contextoTicket.status ===
        "em_atendimento" ||
      contextoTicket.status ===
        "respondido";

    const souDono =
      contextoTicket.usuarioId ===
      eu?.sub;

    const souResponsavel =
      contextoTicket
        .servidorUsuarioId ===
      eu?.sub;

    return (
      !acessoSalaRevogado &&
      statusPermitido &&
      contextoTicket.servidorId !=
        null &&
      (
        souDono ||
        souResponsavel
      )
    );
  }

  function tentarEntrarNoTicket() {
    if (
      !conectado ||
      !possoUsarTempoReal()
    ) {
      if (conectado) socket.emit("sair_ticket", ticketId);
      renderizarEstado();
      return;
    }

    socket.emit(
      "entrar_ticket",
      ticketId
    );

    socket.emit(
      "consultar_tempo_real",
      ticketId
    );
  }


  function candidatoHistorico() {
    return Boolean(
      contextoTicket &&
      (contextoTicket.usuarioId === eu?.sub ||
       contextoTicket.servidorUsuarioId === eu?.sub)
    );
  }

  // Uma sala Socket não é necessária para consultar o histórico HTTP.
  // O backend confirma individualmente a participação numa sessão aceita.
  async function atualizarHistoricoAutorizado() {
    if (!candidatoHistorico()) {
      historicoDisponivel = false;
      renderizarEstado();
      return;
    }
    await carregarHistorico();
  }

  socket.on("acesso_tempo_real_revogado", (dados) => {
    if (Number(dados?.ticketId) !== ticketId) return;
    acessoSalaRevogado = true;
    limparSessaoLocal();
    renderizarEstado();
    void atualizarHistoricoAutorizado();
  });

  socket.on("estado_tempo_real", (sessao) => aplicarEstado(sessao));

  socket.on(
    "tempo_real_solicitado",
    ({
      porUsuarioId,
      expiraEm,
    }) => {
      solicitacaoEmEnvio = false;

      solicitadoPorMim =
        porUsuarioId === eu?.sub;

      sessaoStatus =
        "solicitada";

      sessaoExpiraEm =
        expiraEm;

      renderizarEstado();

      if (
        solicitadoPorMim &&
        expiraEm
      ) {
        iniciarContador(
          expiraEm
        );
      }

      if (
        painel.classList.contains(
          "recolhido"
        )
      ) {
        painel.classList.remove(
          "recolhido"
        );
      }
    }
  );

  socket.on("tempo_real_aceito", () => {
    pararContador();

    sessaoStatus = "ativa", sessaoExpiraEm = null;
    renderizarEstado();
    carregarHistorico();
  });

  socket.on("tempo_real_recusado", () => {
    pararContador();
    sessaoStatus = null; solicitadoPorMim = false, sessaoExpiraEm = null, solicitacaoEmEnvio = false;
    renderizarEstado();
  });

  socket.on("tempo_real_encerrado", () => {
    pararContador();

    sessaoStatus = null; solicitadoPorMim = false, sessaoExpiraEm = null, solicitacaoEmEnvio = false;
    enviandoMensagem = false;
    gerenciadorAnexos?.limpar();
    limparErroMensagem();
    renderizarEstado();
  });

  socket.on("tempo_real_expirado", () => {
    pararContador();

    sessaoStatus = null; solicitadoPorMim = false, sessaoExpiraEm = null, solicitacaoEmEnvio = false;
    renderizarEstado();
    if (trEstado) trEstado.querySelector(".tr-solicitar")?.insertAdjacentHTML("beforebegin",
      `<p class="tr-aguardando">A solicitação expirou.</p>`);
  });

  socket.on("nova_mensagem", (msg) => {
    if (msg.canal !== "tempo_real") return; // só o canal ao vivo
    renderizarBolha(msg);
  });

  /*
   * Estado do ticket
   * ----------------------------------------------------------
   * ticket.js publica o contexto inicial e cada atualização.
   * Assim não consultamos o realtime quando o ticket ainda não
   * foi assumido, está pendente ou já terminou.
   */
  document.addEventListener(
    "arquip:ticket-contexto",
    (evento) => {
      if (
        Number(
          evento?.detail?.id
        ) !== ticketId
      ) {
        return;
      }

      contextoTicket =
        evento.detail;

      if (
        !possoUsarTempoReal()
      ) {
        limparSessaoLocal();
      }

      acessoSalaRevogado = false;
      tentarEntrarNoTicket();
      void atualizarHistoricoAutorizado();
      aplicarAcaoInicialTempoReal();
    }
  );

  const eventosEstado = [
    "assumido",
    "respondido",
    "retomado",
    "pendente",
    "encerrado",
    "cancelado",
  ];

  for (
    const nome of
    eventosEstado
  ) {
    socket.on(
      `ticket:${nome}`,
      (ticket) => {
        if (
          Number(ticket?.id) !==
          ticketId
        ) {
          return;
        }

        document.dispatchEvent(
          new CustomEvent(
            `arquip:ticket-${nome}`,
            {
              detail:
                ticket,
            }
          )
        );

        contextoTicket = {
          id:
            ticket.id,

          status:
            ticket.status,

          usuarioId:
            ticket.usuarioId ??
            ticket.usuario?.id ??
            null,

          servidorId:
            ticket.servidorId ??
            ticket.servidor?.id ??
            null,

          servidorUsuarioId:
            ticket.servidor
              ?.usuario?.id ??
            null,
        };

        if (
          nome ===
            "pendente" ||
          nome ===
            "encerrado" ||
          nome ===
            "cancelado"
        ) {
          limparSessaoLocal();
          socket.emit("sair_ticket", ticketId);
          void atualizarHistoricoAutorizado();
          return;
        }

        /*
         * Assumido/retomado podem tornar este usuário elegível
         * para a room restrita ticket-<id>.
         */
        acessoSalaRevogado = false;
        tentarEntrarNoTicket();
        void atualizarHistoricoAutorizado();
      }
    );
  }

  function aplicarAcaoInicialTempoReal() {
    if (
      acaoTempoRealAplicada ||
      acaoInicial !==
        "tempo-real" ||
      !painel
    ) {
      return;
    }

    acaoTempoRealAplicada =
      true;

    painel.classList.remove(
      "recolhido"
    );

    setTimeout(
      () => {
        const foco =
          trEstado?.querySelector(
            "button:not(:disabled)"
          ) ??
          (
            !trCampo?.disabled
              ? trCampo
              : null
          );

        foco?.focus?.();
      },
      0
    );

    const url =
      new URL(
        window.location.href
      );

    url.searchParams.delete(
      "acao"
    );

    window.history.replaceState(
      {},
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  }


  function limparSessaoLocal() {
    pararContador();

    sessaoStatus =
      null;

    solicitadoPorMim =
      false;

    sessaoExpiraEm =
      null;

    solicitacaoEmEnvio =
      false;

    enviandoMensagem =
      false;

    gerenciadorAnexos?.limpar();
    limparErroMensagem();
    atualizarCompositorTempoReal();
  }

  function liberarSolicitacaoPendente() {
    if (!solicitacaoEmEnvio) return;

    solicitacaoEmEnvio = false;
    renderizarEstado();
  }

  socket.on(
    "erro_tempo_real",
    (mensagem) => {
      liberarSolicitacaoPendente();
      renderizarEstado();
      alert(mensagem);
    }
  );

  socket.on(
    "erro_validacao",
    (erro) => {
      liberarSolicitacaoPendente();

      const detalhe =
        erro?.detalhes?.[0]
          ?.mensagem;

      alert(
        detalhe ||
        erro?.erro ||
        "Dados inválidos."
      );
    }
  );

  socket.on("erro_acesso", (mensagem) => {
    liberarSolicitacaoPendente();
    alert(mensagem);
  });


  function pararContador() {
    if (
      contadorIntervalo !== null
    ) {
      clearInterval(
        contadorIntervalo
      );

      contadorIntervalo = null;
    }
  }


  function segundosRestantes(
    expiraEm
  ) {
    const restante =
      new Date(
        expiraEm
      ).getTime() -
      Date.now();

    return Math.max(
      0,
      Math.ceil(
        restante / 1000
      )
    );
  }


  function iniciarContador(
    expiraEm
  ) {
    pararContador();

    const atualizar = () => {
      const el =
        document.getElementById(
          "trContador"
        );

      if (!el) {
        pararContador();
        return;
      }

      const segundos =
        segundosRestantes(
          expiraEm
        );

      el.textContent =
        `${segundos}s`;

      if (segundos <= 0) {
        pararContador();

        socket.emit(
          "consultar_tempo_real",
          ticketId
        );
      }
    };

    atualizar();

    if (
      segundosRestantes(
        expiraEm
      ) > 0
    ) {
      contadorIntervalo =
        setInterval(
          atualizar,
          1000
        );
    }
  }

  function aplicarEstado(
    sessao
  ) {
    pararContador();

    // A consulta devolve o estado persistido pelo servidor.
    // Inclusive null confirma que não existe pedido em aberto.
    solicitacaoEmEnvio = false;

    if (!sessao) {
      sessaoStatus = null;
      solicitadoPorMim = false;
      sessaoExpiraEm = null;

      renderizarEstado();
      return;
    }

    sessaoStatus =
      sessao.status;

    solicitadoPorMim =
      sessao.solicitadoPorId ===
      eu?.sub;

    sessaoExpiraEm =
      sessao.expiraEm ?? null;

    renderizarEstado();

    if (
      sessao.status ===
      "solicitada" &&
      solicitadoPorMim &&
      sessaoExpiraEm
    ) {
      iniciarContador(
        sessaoExpiraEm
      );
    }

    if (
      sessao.status ===
      "ativa"
    ) {
      carregarHistorico();
    }
  }

  function renderizarEstado() {
    const disponivel =
      possoUsarTempoReal();

    if (!disponivel) {
      trChat.classList.toggle("bloqueado", !historicoDisponivel);

      const mensagem =
        !contextoTicket
          ? "Carregando disponibilidade…"
          : contextoTicket.status ===
              "pendente"
            ? "A conversa ao vivo fica indisponível enquanto o atendimento está pendente."
            : contextoTicket.status ===
                  "encerrado" ||
                contextoTicket.status ===
                  "cancelado"
              ? "Este atendimento está finalizado."
              : contextoTicket.servidorId ==
                    null
                ? "A conversa ao vivo será liberada após um atendente assumir."
                : "A conversa ao vivo é restrita ao solicitante e ao atendente responsável.";

      trEstado.innerHTML = `
        <p class="tr-aguardando">
          ${historicoDisponivel
            ? "Histórico em modo de consulta. Não é possível enviar novas mensagens."
            : mensagem}
        </p>
      `;

      atualizarCompositorTempoReal();
      return;
    }

    const ativo =
      sessaoStatus ===
      "ativa";

    trChat.classList.toggle(
      "bloqueado",
      !ativo && !historicoDisponivel
    );

    if (ativo) {
      trEstado.innerHTML = `
        <div class="tr-acoes">
          <span class="tr-ativo">
            <span class="tr-status-online"></span>
            Conversa ao vivo ativa
          </span>
    
          <button
            type="button"
            class="btn-tr-recusar"
            id="btnEncerrarSessaoTR"
          >
            Encerrar conversa
          </button>
        </div>
      `;

      document
        .getElementById("btnEncerrarSessaoTR")
        ?.addEventListener("click", () => {
          socket.emit(
            "encerrar_tempo_real",
            ticketId
          );
        });

    } else if (
      sessaoStatus ===
      "solicitada"
    ) {
      if (solicitadoPorMim) {
        trEstado.innerHTML = `<p class="tr-aguardando">Aguardando o outro lado aceitar… <span class="tr-contador" id="trContador">60s</span></p>`;

      } else {
        trEstado.innerHTML = `
          <p class="tr-pedido">Solicitaram uma conversa ao vivo.</p>
          <div class="tr-acoes">
            <button class="btn-tr-aceitar" id="btnAceitarTR">Aceitar</button>
            <button class="btn-tr-recusar" id="btnRecusarTR">Recusar</button>
          </div>`;

        document
          .getElementById("btnAceitarTR")
          ?.addEventListener(
            "click",
            () =>
              socket.emit(
                "aceitar_tempo_real",
                ticketId
              )
          );

        document
          .getElementById("btnRecusarTR")
          ?.addEventListener(
            "click",
            () =>
              socket.emit(
                "recusar_tempo_real",
                ticketId
              )
          );
      }

    } else {
      // Evita que o Socket.IO enfileire um pedido feito offline.
      if (!conectado) {
        trEstado.innerHTML = `
          <button class="btn-tr-solicitar" type="button" disabled>
            Reconectando…
          </button>
        `;

        atualizarCompositorTempoReal();
        return;
      }

      if (solicitacaoEmEnvio) {
        trEstado.innerHTML = `
          <button
            class="btn-tr-solicitar"
            type="button"
            disabled
          >
            Enviando solicitação…
          </button>
        `;

        atualizarCompositorTempoReal();
        return;
      }

      trEstado.innerHTML = `
        <button
          class="btn-tr-solicitar tr-solicitar"
          id="btnSolicitarTR"
          type="button"
        >
          <i class="bi bi-broadcast"></i>
          Solicitar conversa em tempo real
        </button>
      `;

      document
        .getElementById(
          "btnSolicitarTR"
        )
        ?.addEventListener(
          "click",
          () => {
            if (!conectado || !socket.connected) {
              renderizarEstado();
              return;
            }

            solicitacaoEmEnvio = true;
            renderizarEstado();

            socket.emit(
              "solicitar_tempo_real",
              ticketId
            );
          }
        );
    }

    atualizarCompositorTempoReal();
  }

  function atualizarCompositorTempoReal() {
    const ativo =
      conectado &&
      possoUsarTempoReal() &&
      sessaoStatus ===
        "ativa";

    const estadoAnexos =
      gerenciadorAnexos?.estado?.() ?? {
        temAnexos:
          false,
        bloqueiaEnvio:
          false,
      };

    const temTexto =
      trCampo?.value
        .trim()
        .length > 0;

    const podeEditar =
      ativo &&
      !enviandoMensagem;

    if (trCampo) {
      trCampo.disabled =
        !podeEditar;
    }

    gerenciadorAnexos
      ?.definirHabilitado(
        podeEditar
      );

    if (trEnviar) {
      trEnviar.disabled =
        !podeEditar ||
        estadoAnexos.bloqueiaEnvio ||
        (
          !temTexto &&
          !estadoAnexos.temAnexos
        );

      trEnviar.classList.toggle(
        "carregando",
        enviandoMensagem
      );

      const icone =
        trEnviar.querySelector(
          "i"
        );

      if (icone) {
        icone.className =
          enviandoMensagem
            ? "bi bi-arrow-repeat"
            : "bi bi-send-fill";
      }
    }
  }

  // ---- Mensagens ----
  async function carregarHistorico() {
    try {
      const msgs =
        await api.get(
          `/tickets/${ticketId}/mensagens?canal=tempo_real`
        );

      trMensagens.innerHTML =
        "";

      mensagensRenderizadas.clear();

      msgs.forEach(
        renderizarBolha
      );
      historicoDisponivel = true;
      renderizarEstado();
    } catch (erro) {
      historicoDisponivel = false;
      trMensagens.innerHTML = "";
      mensagensRenderizadas.clear();
      renderizarEstado();
      // Observadores/usuários sem sessão aceita recebem 403 legitimamente.
      if (erro?.status !== 403 && erro?.status !== 404) {
        console.warn("Falha ao consultar o histórico do tempo real:", erro);
      }
    }
  }

  function renderizarBolha(msg) {
    if (!msg) {
      return;
    }

    const id =
      Number(
        msg.id
      );

    if (
      Number.isInteger(id) &&
      mensagensRenderizadas.has(id)
    ) {
      return;
    }

    const texto =
      String(
        msg.conteudo ??
        ""
      ).trim();

    const anexos =
      Array.isArray(
        msg.anexos
      )
        ? msg.anexos
        : [];

    if (
      !texto &&
      anexos.length === 0
    ) {
      return;
    }

    if (
      Number.isInteger(id)
    ) {
      mensagensRenderizadas.add(
        id
      );
    }

    const ehMinha =
      msg.usuarioId ===
      eu?.sub;

    const linha =
      document.createElement(
        "div"
      );

    linha.className =
      `tr-linha ${
        ehMinha
          ? "minha"
          : "outra"
      }`;

    const balao =
      document.createElement(
        "div"
      );

    balao.className =
      "tr-balao";

    if (texto) {
      const corpo =
        document.createElement(
          "div"
        );

      corpo.className =
        "tr-balao-texto";

      corpo.textContent =
        texto;

      balao.appendChild(
        corpo
      );
    }

    if (anexos.length) {
      const container =
        document.createElement(
          "div"
        );

      container.className =
        `tr-anexos-mensagem${
          texto
            ? " tem-texto"
            : ""
        }`;

      balao.appendChild(
        container
      );

      anexosHelper
        ?.renderizarPersistidos?.(
          container,
          anexos,
          api
        );
    }

    const hora =
      document.createElement(
        "span"
      );

    hora.className =
      "tr-hora";

    hora.textContent =
      formatarHora(
        msg.criadoEm
      );

    balao.appendChild(
      hora
    );

    linha.appendChild(
      balao
    );

    trMensagens.appendChild(
      linha
    );

    trMensagens.scrollTop =
      trMensagens.scrollHeight;
  }

  function formatarHora(iso) {
    return iso
      ? new Date(iso)
          .toLocaleTimeString(
            "pt-BR",
            {
              hour:
                "2-digit",
              minute:
                "2-digit",
            }
          )
      : "";
  }

  function limparErroMensagem() {
    if (trErroMensagem) {
      trErroMensagem.textContent =
        "";
    }
  }

  async function enviar() {
    if (
      enviandoMensagem ||
      !conectado ||
      sessaoStatus !==
        "ativa" ||
      !possoUsarTempoReal()
    ) {
      return;
    }

    const texto =
      trCampo.value.trim();

    const estadoAnexos =
      gerenciadorAnexos
        ?.estado?.() ?? {
          temAnexos:
            false,
          bloqueiaEnvio:
            false,
        };

    if (
      estadoAnexos.bloqueiaEnvio
    ) {
      return;
    }

    if (
      !texto &&
      !estadoAnexos.temAnexos
    ) {
      return;
    }

    limparErroMensagem();
    enviandoMensagem =
      true;

    atualizarCompositorTempoReal();

    try {
      let mensagem;

      if (
        estadoAnexos.temAnexos
      ) {
        const formulario =
          new FormData();

        formulario.append(
          "conteudo",
          texto
        );

        const arquivos =
          gerenciadorAnexos
            .arquivos();

        for (
          const arquivo of
          arquivos
        ) {
          formulario.append(
            "anexos",
            arquivo,
            arquivo.name
          );
        }

        gerenciadorAnexos
          .marcarEnvioIniciado();

        mensagem =
          await api.postForm(
            `/tickets/${ticketId}/tempo-real/mensagens`,
            formulario,
            {
              onProgresso:
                ({ proporcao }) =>
                  gerenciadorAnexos
                    .atualizarProgresso(
                      proporcao
                    ),
            }
          );

      } else {
        mensagem =
          await api.post(
            `/tickets/${ticketId}/tempo-real/mensagens`,
            {
              conteudo:
                texto,
            }
          );
      }

      /*
       * O broadcast Socket pode chegar antes ou depois do HTTP 201.
       * renderizarBolha deduplica por mensagem.id, então ambos são seguros.
       */
      renderizarBolha(
        mensagem
      );

      trCampo.value =
        "";

      gerenciadorAnexos
        ?.limpar();

    } catch (erro) {
      gerenciadorAnexos
        ?.restaurarAposFalha();

      if (trErroMensagem) {
        trErroMensagem.textContent =
          erro?.message ||
          "Não foi possível enviar a mensagem.";
      }

      if (
        erro?.status ===
        409
      ) {
        socket.emit(
          "consultar_tempo_real",
          ticketId
        );
      }

    } finally {
      enviandoMensagem =
        false;

      atualizarCompositorTempoReal();

      if (
        !trCampo.disabled
      ) {
        trCampo.focus();
      }
    }
  }

  /*
   * Garantia adicional após o PATCH /assumir.
   *
   * ticket.js dispara este evento depois que a API confirma a
   * atribuição. Isso cobre inclusive a pequena janela em que a
   * resposta HTTP chega antes do evento Socket ticket:assumido.
   */
  document.addEventListener(
    "arquip:reentrar-ticket",
    (evento) => {
      if (
        Number(
          evento?.detail
            ?.ticketId
        ) !== ticketId
      ) {
        return;
      }

      tentarEntrarNoTicket();
    }
  );

  // ---- Eventos de UI ----
  aba.addEventListener(
    "click",
    () =>
      painel.classList.toggle(
        "recolhido"
      )
  );

  fechar.addEventListener(
    "click",
    () =>
      painel.classList.add(
        "recolhido"
      )
  );

  trEnviar.addEventListener(
    "click",
    () =>
      void enviar()
  );

  trCampo.addEventListener(
    "input",
    atualizarCompositorTempoReal
  );

  trCampo.addEventListener(
    "keydown",
    (evento) => {
      if (
        evento.key ===
        "Enter"
      ) {
        evento.preventDefault();
        void enviar();
      }
    }
  );

  atualizarCompositorTempoReal();
})();
