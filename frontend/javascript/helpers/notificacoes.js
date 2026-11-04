(function () {
  const token =
    localStorage.getItem(
      "token"
    );

  const menu =
    document.getElementById(
      "menuNotificacoes"
    );

  const botao =
    document.getElementById(
      "btnNotificacoes"
    );

  const dropdown =
    document.getElementById(
      "dropdownNotificacoes"
    );

  const contador =
    document.getElementById(
      "contadorNotificacoes"
    );

  const resumo =
    document.getElementById(
      "resumoNotificacoes"
    );

  const lista =
    document.getElementById(
      "listaNotificacoes"
    );

  const estado =
    document.getElementById(
      "estadoNotificacoes"
    );

  const btnMarcarTodas =
    document.getElementById(
      "btnMarcarTodasLidas"
    );


  const toggleSom =
    document.getElementById(
      "toggleSomNotificacoes"
    );

  if (
    !token ||
    !menu ||
    !botao ||
    !dropdown ||
    !contador ||
    !lista ||
    !estado
  ) {
    return;
  }

  let notificacoes = [];
  let quantidadeNaoLidas = 0;
  let carregado = false;

  let timerContagemExpiracao =
    null;

  let timerListaExpiracao =
    null;

  /*
   * Som
   * ----------------------------------------------------------
   * Web Audio API: sem MP3, CDN ou API externa.
   *
   * Navegadores normalmente exigem ao menos uma interação do
   * usuário antes de permitir áudio. Por isso "desbloqueamos"
   * o AudioContext no primeiro pointerdown/keydown.
   */
  let audioContext =
    null;

  let audioLiberado =
    false;

  const catalogoNotificacoes = {
    convite_observador: {
      rotulo: 'Convite para observar atendimento', icone: 'bi-eye', som: null,
      acao: 'Responder convite', iconeAcao: 'bi-person-check', destino: null,
    },
    observador_atualizacao: {
      rotulo: 'Atualização de atendimento observado', icone: 'bi-eye', som: null,
      acao: 'Ver atendimento', iconeAcao: 'bi-arrow-right', destino: null,
    },
    ticket_assumido: {
      rotulo:
        "Atendimento assumido",
      icone:
        "bi-person-check",
      som:
        null,
      acao:
        "Ver atendimento",
      iconeAcao:
        "bi-arrow-right",
      destino:
        null,
    },

    nova_resposta: {
      rotulo:
        "Sua vez de responder",
      icone:
        "bi-chat-left-text",
      som:
        "resposta",
      acao:
        "Responder",
      iconeAcao:
        "bi-reply",
      destino:
        "responder",
    },

    ticket_pendente: {
      rotulo:
        "Atendimento pendente",
      icone:
        "bi-pause-circle",
      som:
        null,
      acao:
        "Ver detalhes",
      iconeAcao:
        "bi-eye",
      destino:
        "detalhes",
    },

    ticket_retomado: {
      rotulo:
        "Atendimento retomado",
      icone:
        "bi-play-circle",
      som:
        null,
      acao:
        "Acompanhar",
      iconeAcao:
        "bi-arrow-right",
      destino:
        null,
    },

    ticket_encerrado: {
      rotulo:
        "Atendimento encerrado",
      icone:
        "bi-check2-circle",
      som:
        null,
      acao:
        "Visualizar",
      iconeAcao:
        "bi-eye",
      destino:
        null,
    },

    solicitacao_tempo_real: {
      rotulo:
        "Conversa ao vivo solicitada",
      icone:
        "bi-chat-dots",
      som:
        "tempo_real",
      acao:
        "Abrir conversa",
      iconeAcao:
        "bi-chat-dots",
      destino:
        "tempo-real",
    },
  };

  /*
   * Paleta controlada e determinística.
   * A sigla do núcleo escolhe uma posição; portanto NUSIST,
   * por exemplo, mantém a mesma cor entre sessões/usuários.
   *
   * Não persistimos cor no banco porque ela ainda é apenas
   * identidade visual, não uma regra de negócio.
   */
  const paletaNucleos = [
    "#087EA4",
    "#6D5BD0",
    "#2E7D5B",
    "#A96300",
    "#A33D63",
    "#087F71",
    "#66564A",
    "#536878",
  ];

  const chaveSincronizacao =
    "arquipNotificacoesSync";

  botao.addEventListener(
    "click",
    async (evento) => {
      evento.stopPropagation();

      const vaiAbrir =
        dropdown.hidden;

      if (vaiAbrir) {
        abrir();

        if (!carregado) {
          await carregar();
        }
      } else {
        fechar();
      }
    }
  );

  btnMarcarTodas
    ?.addEventListener(
      "click",
      async (evento) => {
        evento.stopPropagation();

        await marcarTodasComoLidas();
      }
    );


  if (toggleSom) {
    toggleSom.checked =
      sonsAtivados();

    toggleSom.addEventListener(
      "change",
      () => {
        if (
          toggleSom.checked
        ) {
          localStorage.removeItem(
            "notificacoesSom"
          );

          void desbloquearAudio();

        } else {
          localStorage.setItem(
            "notificacoesSom",
            "desativado"
          );
        }
      }
    );
  }

  document.addEventListener(
    "click",
    (evento) => {
      if (
        !menu.contains(
          evento.target
        )
      ) {
        fechar();
      }
    }
  );

  document.addEventListener(
    "keydown",
    (evento) => {
      if (
        evento.key ===
        "Escape"
      ) {
        fechar();
      }
    }
  );

  document.addEventListener(
    "pointerdown",
    desbloquearAudio,
    {
      once:
        true,
      capture:
        true,
    }
  );

  document.addEventListener(
    "keydown",
    desbloquearAudio,
    {
      once:
        true,
      capture:
        true,
    }
  );

  window.addEventListener(
    "storage",
    (evento) => {
      if (
        evento.key ===
        "notificacoesSom"
      ) {
        if (toggleSom) {
          toggleSom.checked =
            sonsAtivados();
        }

        return;
      }

      if (
        evento.key ===
        chaveSincronizacao
      ) {
        void sincronizarEstadoDoBanco();
      }
    }
  );

  document.addEventListener(
    "arquip:notificacoes-ticket-lidas",
    (evento) => {
      const id =
        Number(
          evento?.detail?.ticketId
        );

      if (!id) {
        return;
      }

      const agora =
        evento?.detail?.lidaEm ??
        new Date().toISOString();

      if (carregado) {
        notificacoes =
          notificacoes.map(
            (item) =>
              Number(
                item.ticketId
              ) === id
                ? {
                    ...item,
                    lidaEm:
                      item.lidaEm ??
                      agora,
                  }
                : item
          );

        renderizar();
      }

      void carregarContagem();
      avisarOutrasAbas();
    }
  );

  iniciarSocket();
  carregarContagem();

  function iniciarSocket() {
    const socket =
      window.ArquipSocket
        ?.obter?.();

    if (!socket) {
      return;
    }

    socket.on(
      "notificacao:nova",
      (notificacao) => {
        receberNova(
          notificacao
        );
      }
    );

    socket.on(
      "notificacao:invalidada",
      (payload) => {
        receberInvalidacao(
          payload
        );
      }
    );
  }

  async function carregar() {
    mostrarEstado(
      "Carregando notificações…"
    );

    try {
      const [itens, contagem] =
        await Promise.all([
          api.get(
            "/notificacoes?limite=20"
          ),

          api.get(
            "/notificacoes/nao-lidas"
          ),
        ]);

      notificacoes =
        Array.isArray(itens)
          ? itens
          : [];

      quantidadeNaoLidas =
        Number(
          contagem?.quantidade ??
          0
        );

      carregado =
        true;

      agendarAtualizacaoContagem(
        contagem
          ?.proximaExpiracaoEm
      );

      podarExpiradasDaLista();
      agendarExpiracaoDaLista();

      renderizar();

    } catch (erro) {
      mostrarEstado(
        erro?.message ||
        "Não foi possível carregar as notificações."
      );
    }
  }

  async function carregarContagem() {
    try {
      const resposta =
        await api.get(
          "/notificacoes/nao-lidas"
        );

      quantidadeNaoLidas =
        Number(
          resposta?.quantidade ??
          0
        );

      agendarAtualizacaoContagem(
        resposta
          ?.proximaExpiracaoEm
      );

      atualizarContador();

    } catch {
      // Badge não deve quebrar o restante do header.
    }
  }

  function receberNova(
    notificacao
  ) {
    if (
      !notificacao?.id
    ) {
      return;
    }

    const existe =
      notificacoes.some(
        (item) =>
          item.id ===
          notificacao.id
      );

    /*
     * Socket.IO pode reconectar/reentregar em alguns fluxos.
     * Não duplicamos badge nem som para o mesmo ID.
     */
    if (existe) {
      return;
    }

    notificacoes.unshift(
      notificacao
    );

    notificacoes =
      notificacoes.slice(
        0,
        20
      );

    if (
      !notificacao.lidaEm
    ) {
      quantidadeNaoLidas +=
        1;

      void tocarSomNotificacao(
        notificacao
      );
    }

    atualizarContador();

    if (
      notificacao.expiraEm
    ) {
      agendarAtualizacaoContagem(
        notificacao.expiraEm
      );
    }

    if (carregado) {
      podarExpiradasDaLista();
      agendarExpiracaoDaLista();
      renderizar();
    }
  }

  function receberInvalidacao(
    payload
  ) {
    const ids =
      Array.isArray(
        payload?.ids
      )
        ? payload.ids.map(
            Number
          )
        : [];

    if (
      ids.length ===
      0
    ) {
      return;
    }

    if (carregado) {
      const conjunto =
        new Set(
          ids
        );

      notificacoes =
        notificacoes.filter(
          (item) =>
            !conjunto.has(
              Number(
                item.id
              )
            )
        );

      agendarExpiracaoDaLista();
      renderizar();
    }

    /*
     * Não tentamos adivinhar localmente quantas invalidadas
     * estavam não lidas. O banco é a fonte da verdade.
     */
    void carregarContagem();
  }

  function abrir() {
    dropdown.hidden =
      false;

    botao.setAttribute(
      "aria-expanded",
      "true"
    );
  }

  function fechar() {
    dropdown.hidden =
      true;

    botao.setAttribute(
      "aria-expanded",
      "false"
    );
  }

  function renderizar() {
    lista.innerHTML =
      "";

    atualizarContador();

    if (
      notificacoes.length ===
      0
    ) {
      mostrarEstado(
        "Nenhuma notificação por aqui."
      );

      return;
    }

    estado.hidden =
      true;

    for (
      const notificacao of
      notificacoes
    ) {
      const item =
        document.createElement(
          "article"
        );

      item.className =
        `notificacao-item ${
          notificacao.lidaEm
            ? ""
            : "nao-lida"
        }`;

      item.dataset
        .notificacaoId =
          String(
            notificacao.id
          );

      item.style.setProperty(
        "--notificacao-acento",
        corDoNucleo(
          notificacao.ticket
            ?.nucleo?.sigla
        )
      );

      const configuracao =
        catalogoNotificacoes[
          notificacao.tipo
        ] ??
        {};

      const possuiTicket =
        Boolean(
          notificacao.ticketId
        );

      item.innerHTML = `
        <span
          class="notificacao-icone"
          aria-hidden="true"
        >
          <i class="bi ${iconeDoTipo(
            notificacao.tipo
          )}"></i>
        </span>

        <div class="notificacao-conteudo">
          <div class="notificacao-topo">
            <strong class="notificacao-titulo">
              ${escapar(
                tituloDaNotificacao(
                  notificacao
                )
              )}
            </strong>

            ${
              notificacao.lidaEm
                ? ""
                : `
                  <span
                    class="notificacao-ponto"
                    aria-label="Não lida"
                  ></span>
                `
            }
          </div>

          <p class="notificacao-texto">
            ${escapar(
              notificacao.conteudo ??
              ""
            )}
          </p>

          <div class="notificacao-meta">
            <span>
              ${escapar(
                tempoRelativo(
                  notificacao.criadoEm
                )
              )}
            </span>

            ${
              notificacao.ticket
                ?.nucleo?.sigla
                ? `
                  <span aria-hidden="true">·</span>

                  <span class="notificacao-nucleo">
                    ${escapar(
                      notificacao.ticket.nucleo.sigla
                    )}
                  </span>
                `
                : ""
            }

            ${
              possuiTicket
                ? `
                  <span aria-hidden="true">·</span>

                  <span>
                    Atendimento #${Number(
                      notificacao.ticketId
                    )}
                  </span>
                `
                : ""
            }
          </div>

          <div class="notificacao-acoes">
            ${
              notificacao.tipo === 'convite_observador'
                ? `<button type="button" class="notificacao-acao notificacao-acao-principal" data-acao="aceitar-observacao">Aceitar</button>
                   <button type="button" class="notificacao-acao notificacao-acao-secundaria" data-acao="recusar-observacao">Recusar</button>`
                : ''
            }
            ${
              possuiTicket && notificacao.tipo !== 'convite_observador'
                ? `
                  <button
                    type="button"
                    class="notificacao-acao notificacao-acao-principal"
                    data-acao="abrir"
                  >
                    <span>
                      ${escapar(
                        configuracao.acao ??
                        "Visualizar"
                      )}
                    </span>

                    <i
                      class="bi ${
                        configuracao.iconeAcao ??
                        "bi-arrow-right"
                      }"
                      aria-hidden="true"
                    ></i>
                  </button>
                `
                : ""
            }

            ${
              notificacao.lidaEm
                ? ""
                : `
                  <button
                    type="button"
                    class="notificacao-acao notificacao-acao-secundaria"
                    data-acao="marcar-lida"
                  >
                    Marcar como lida
                  </button>
                `
            }
          </div>
        </div>
      `;

      for (const [acao, resposta] of [['aceitar-observacao', 'aceitar'], ['recusar-observacao', 'recusar']]) {
        item.querySelector(`[data-acao="${acao}"]`)?.addEventListener('click', async (evento) => {
          evento.stopPropagation();
          try {
            await api.patch(`/tickets/${Number(notificacao.ticketId)}/observadores/convite`, { resposta });
            await carregar();
            if (resposta === 'aceitar') {
              // Abrir o ticket passa a ser permitido depois do aceite.
              await abrirNotificacao(notificacao);
            }
          } catch (erro) { alert(erro.message || 'Não foi possível responder ao convite.'); }
        });
      }
      item
        .querySelector(
          '[data-acao="abrir"]'
        )
        ?.addEventListener(
          "click",
          async () => {
            await abrirNotificacao(
              notificacao
            );
          }
        );

      item
        .querySelector(
          '[data-acao="marcar-lida"]'
        )
        ?.addEventListener(
          "click",
          async () => {
            await marcarNotificacaoComoLida(
              notificacao
            );

            renderizar();
          }
        );

      lista.appendChild(
        item
      );
    }
  }

  async function marcarNotificacaoComoLida(
    notificacao
  ) {
    if (
      notificacao.lidaEm
    ) {
      return true;
    }

    try {
      const atualizada =
        await api.patch(
          `/notificacoes/${notificacao.id}/lida`
        );

      notificacao.lidaEm =
        atualizada?.lidaEm ??
        new Date()
          .toISOString();

      quantidadeNaoLidas =
        Math.max(
          0,
          quantidadeNaoLidas -
            1
        );

      atualizarContador();
      avisarOutrasAbas();

      return true;

    } catch (erro) {
      console.warn(
        "Não foi possível marcar a notificação como lida:",
        erro
      );

      return false;
    }
  }

  async function abrirNotificacao(
    notificacao
  ) {
    /*
     * Navegar é a ação principal.
     *
     * Tentamos registrar a leitura antes, mas uma falha isolada
     * no PATCH não deve prender o usuário no dropdown.
     */
    await marcarNotificacaoComoLida(
      notificacao
    );

    if (
      notificacao.ticketId
    ) {
      const destino =
        catalogoNotificacoes[
          notificacao.tipo
        ]?.destino;

      const url =
        new URL(
          window.arquipUrl("/ticket"),
          window.location.origin
        );

      url.searchParams.set(
        "ticket",
        String(
          notificacao.ticketId
        )
      );

      if (destino) {
        url.searchParams.set(
          "acao",
          destino
        );
      }

      window.location.href =
        `${url.pathname}${url.search}`;

      return;
    }

    renderizar();
  }

  async function marcarTodasComoLidas() {
    if (
      quantidadeNaoLidas ===
      0
    ) {
      return;
    }

    btnMarcarTodas.disabled =
      true;

    try {
      await api.patch(
        "/notificacoes/lidas"
      );

      const agora =
        new Date()
          .toISOString();

      notificacoes =
        notificacoes.map(
          (item) => ({
            ...item,

            lidaEm:
              item.lidaEm ??
              agora,
          })
        );

      quantidadeNaoLidas =
        0;

      renderizar();
      avisarOutrasAbas();

    } catch (erro) {
      console.warn(
        "Não foi possível marcar as notificações como lidas:",
        erro
      );

    } finally {
      btnMarcarTodas.disabled =
        false;
    }
  }

  function avisarOutrasAbas() {
    try {
      localStorage.setItem(
        chaveSincronizacao,
        JSON.stringify({
          instante:
            Date.now(),
        })
      );
    } catch {
      // Sincronização multiaba é melhoria progressiva.
    }
  }

  async function sincronizarEstadoDoBanco() {
    await carregarContagem();

    if (!carregado) {
      return;
    }

    try {
      const itens =
        await api.get(
          "/notificacoes?limite=20"
        );

      notificacoes =
        Array.isArray(itens)
          ? itens
          : [];

      podarExpiradasDaLista();
      agendarExpiracaoDaLista();
      renderizar();

    } catch {
      // A próxima abertura do dropdown tentará novamente.
    }
  }


  function sonsAtivados() {
    /*
     * Default = ligado.
     *
     * No futuro podemos colocar um toggle no dropdown:
     * localStorage.setItem("notificacoesSom", "desativado")
     */
    return (
      localStorage.getItem(
        "notificacoesSom"
      ) !==
      "desativado"
    );
  }

  function obterAudioContext() {
    if (
      audioContext
    ) {
      return audioContext;
    }

    const AudioContextClass =
      window.AudioContext ||
      window.webkitAudioContext;

    if (
      !AudioContextClass
    ) {
      return null;
    }

    audioContext =
      new AudioContextClass();

    return audioContext;
  }

  async function desbloquearAudio() {
    if (
      !sonsAtivados()
    ) {
      return;
    }

    const contexto =
      obterAudioContext();

    if (!contexto) {
      return;
    }

    try {
      if (
        contexto.state ===
        "suspended"
      ) {
        await contexto.resume();
      }

      audioLiberado =
        contexto.state ===
        "running";

    } catch {
      audioLiberado =
        false;
    }
  }

  async function tocarSomNotificacao(
    notificacao
  ) {
    const configuracao =
      catalogoNotificacoes[
        notificacao?.tipo
      ];

    if (
      !sonsAtivados() ||
      !configuracao?.som
    ) {
      return;
    }

    const contexto =
      obterAudioContext();

    if (
      !contexto ||
      !audioLiberado ||
      contexto.state !==
        "running"
    ) {
      return;
    }

    const reproduzir =
      () => {
        if (
          configuracao.som ===
          "tempo_real"
        ) {
          tocarSequencia(
            [
              {
                frequencia:
                  784,
                duracao:
                  0.12,
                atraso:
                  0,
                volume:
                  0.085,
              },
              {
                frequencia:
                  1046.5,
                duracao:
                  0.16,
                atraso:
                  0.14,
                volume:
                  0.09,
              },
            ]
          );

          return;
        }

        if (
          configuracao.som ===
          "resposta"
        ) {
          tocarSequencia(
            [
              {
                frequencia:
                  659.25,
                duracao:
                  0.11,
                atraso:
                  0,
                volume:
                  0.065,
              },
              {
                frequencia:
                  783.99,
                duracao:
                  0.13,
                atraso:
                  0.10,
                volume:
                  0.07,
              },
            ]
          );
        }
      };

    /*
     * Uma aba = uma conexão Socket.
     * Com duas abas abertas, ambas recebem notificacao:nova.
     *
     * navigator.locks garante que só uma aba toque o som
     * daquele ID nos navegadores que suportam Web Locks.
     */
    const nomeLock =
      `arquip-notificacao-som-${notificacao.id}`;

    if (
      navigator.locks?.request
    ) {
      await navigator.locks.request(
        nomeLock,
        {
          ifAvailable:
            true,
        },
        (lock) => {
          if (!lock) {
            return;
          }

          reproduzir();
        }
      );

      return;
    }

    /*
     * Fallback simples para browsers sem Web Locks.
     * Não é tão forte quanto o lock atômico, mas reduz
     * bastante a chance de som duplicado.
     */
    const chave =
      "arquipUltimoSomNotificacao";

    const ultimo =
      localStorage.getItem(
        chave
      );

    if (
      ultimo ===
      String(
        notificacao.id
      )
    ) {
      return;
    }

    localStorage.setItem(
      chave,
      String(
        notificacao.id
      )
    );

    reproduzir();
  }

  function tocarSequencia(
    notas
  ) {
    const contexto =
      audioContext;

    if (!contexto) {
      return;
    }

    const inicio =
      contexto.currentTime;

    for (
      const nota of
      notas
    ) {
      const oscilador =
        contexto.createOscillator();

      const ganho =
        contexto.createGain();

      const comeca =
        inicio +
        nota.atraso;

      const termina =
        comeca +
        nota.duracao;

      oscilador.type =
        "sine";

      oscilador.frequency.setValueAtTime(
        nota.frequencia,
        comeca
      );

      /*
       * Ataque e queda curtos para não soar como "beep seco".
       */
      ganho.gain.setValueAtTime(
        0.0001,
        comeca
      );

      ganho.gain.exponentialRampToValueAtTime(
        nota.volume,
        comeca + 0.015
      );

      ganho.gain.exponentialRampToValueAtTime(
        0.0001,
        termina
      );

      oscilador.connect(
        ganho
      );

      ganho.connect(
        contexto.destination
      );

      oscilador.start(
        comeca
      );

      oscilador.stop(
        termina + 0.02
      );
    }
  }


  function agendarAtualizacaoContagem(
    expiraEm
  ) {
    if (
      timerContagemExpiracao !==
      null
    ) {
      clearTimeout(
        timerContagemExpiracao
      );

      timerContagemExpiracao =
        null;
    }

    if (!expiraEm) {
      return;
    }

    const atraso =
      new Date(
        expiraEm
      ).getTime() -
      Date.now();

    timerContagemExpiracao =
      setTimeout(
        () => {
          timerContagemExpiracao =
            null;

          void carregarContagem();

          if (carregado) {
            podarExpiradasDaLista();
            agendarExpiracaoDaLista();
            renderizar();
          }
        },
        Math.max(
          0,
          atraso
        ) + 100
      );
  }

  function agendarExpiracaoDaLista() {
    if (
      timerListaExpiracao !==
      null
    ) {
      clearTimeout(
        timerListaExpiracao
      );

      timerListaExpiracao =
        null;
    }

    const expiracoes =
      notificacoes
        .map(
          (item) =>
            item.expiraEm
              ? new Date(
                  item.expiraEm
                ).getTime()
              : null
        )
        .filter(
          (valor) =>
            valor !== null &&
            valor >
              Date.now()
        );

    if (
      expiracoes.length ===
      0
    ) {
      return;
    }

    const proxima =
      Math.min(
        ...expiracoes
      );

    timerListaExpiracao =
      setTimeout(
        () => {
          timerListaExpiracao =
            null;

          podarExpiradasDaLista();
          agendarExpiracaoDaLista();
          renderizar();

          void carregarContagem();
        },
        Math.max(
          0,
          proxima -
          Date.now()
        ) + 100
      );
  }

  function podarExpiradasDaLista() {
    const agora =
      Date.now();

    notificacoes =
      notificacoes.filter(
        (item) => {
          if (
            !item.expiraEm
          ) {
            return true;
          }

          return (
            new Date(
              item.expiraEm
            ).getTime() >
            agora
          );
        }
      );
  }

  function atualizarContador() {
    const quantidade =
      Math.max(
        0,
        quantidadeNaoLidas
      );

    contador.hidden =
      quantidade === 0;

    contador.textContent =
      quantidade > 99
        ? "99+"
        : String(
            quantidade
          );

    contador.setAttribute(
      "aria-label",
      `${quantidade} ${
        quantidade === 1
          ? "notificação não lida"
          : "notificações não lidas"
      }`
    );

    if (resumo) {
      resumo.textContent =
        quantidade === 0
          ? "Você está em dia"
          : quantidade === 1
            ? "1 notificação não lida"
            : `${quantidade} notificações não lidas`;
    }

    if (btnMarcarTodas) {
      btnMarcarTodas.hidden =
        quantidade === 0;
    }
  }

  function mostrarEstado(
    mensagem
  ) {
    lista.innerHTML =
      "";

    estado.hidden =
      false;

    estado.textContent =
      mensagem;
  }

  function tituloDaNotificacao(
    notificacao
  ) {
    return (
      notificacao.titulo ||
      rotuloDoTipo(
        notificacao.tipo
      )
    );
  }

  function rotuloDoTipo(
    tipo
  ) {
    return (
      catalogoNotificacoes[
        tipo
      ]?.rotulo ??
      "Atualização"
    );
  }

  function iconeDoTipo(
    tipo
  ) {
    return (
      catalogoNotificacoes[
        tipo
      ]?.icone ??
      "bi-bell"
    );
  }

  function corDoNucleo(
    sigla
  ) {
    if (!sigla) {
      return (
        "var(--azul-arquip)"
      );
    }

    let hash =
      0;

    for (
      const caractere of
      sigla
    ) {
      hash =
        (
          hash * 31 +
          caractere.charCodeAt(
            0
          )
        ) >>> 0;
    }

    return paletaNucleos[
      hash %
      paletaNucleos.length
    ];
  }

  function tempoRelativo(
    iso
  ) {
    if (!iso) {
      return "";
    }

    const data =
      new Date(
        iso
      );

    const diferenca =
      Date.now() -
      data.getTime();

    const segundos =
      Math.floor(
        diferenca / 1000
      );

    if (segundos < 45) {
      return "agora";
    }

    const minutos =
      Math.floor(
        segundos / 60
      );

    if (minutos < 60) {
      return `há ${minutos} min`;
    }

    const horas =
      Math.floor(
        minutos / 60
      );

    if (horas < 24) {
      return `há ${horas} h`;
    }

    const dias =
      Math.floor(
        horas / 24
      );

    if (dias < 7) {
      return `há ${dias} d`;
    }

    return data.toLocaleDateString(
      "pt-BR"
    );
  }

  function escapar(
    valor
  ) {
    const elemento =
      document.createElement(
        "div"
      );

    elemento.textContent =
      valor ?? "";

    return elemento.innerHTML;
  }
})();