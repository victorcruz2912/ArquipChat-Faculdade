// ============================================================
// anexos.js — comportamento compartilhado de anexos do ArquipChat.
//
// Responsabilidades de FRONTEND/UX:
// - limite/tipo/tamanho antes do envio;
// - leitura rápida de magic bytes;
// - preview local de imagem;
// - estado preparando/pronto/enviando/processando/erro;
// - renderização de anexos persistidos e download autenticado.
//
// Segurança continua no backend. Este helper pode ser ignorado ou
// alterado pelo cliente e, por isso, nunca substitui a validação do servidor.
// ============================================================
(function (global) {
  const MAX_ANEXOS = 3;
  const MAX_TAMANHO_ANEXO = 10 * 1024 * 1024;

  const TIPOS_ANEXO = Object.freeze({
    'application/pdf': {
      extensoes: ['.pdf'],
      icone: 'bi-file-earmark-pdf',
    },
    'image/png': {
      extensoes: ['.png'],
      icone: 'bi-file-earmark-image',
    },
    'image/jpeg': {
      extensoes: ['.jpg', '.jpeg'],
      icone: 'bi-file-earmark-image',
    },
  });

  function escapar(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
  }

  function escaparAtributo(texto) {
    return String(texto ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('"', '&quot;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');
  }

  function extensaoArquivo(nome) {
    const indice = String(nome ?? '').lastIndexOf('.');
    return indice >= 0
      ? String(nome).slice(indice).toLowerCase()
      : '';
  }

  function chaveArquivo(arquivo) {
    return [
      arquivo.name,
      arquivo.size,
      arquivo.lastModified,
    ].join(':');
  }

  function formatarTamanhoArquivo(bytes) {
    const tamanho = Number(bytes);

    if (!Number.isFinite(tamanho) || tamanho < 0) {
      return '—';
    }

    if (tamanho < 1024) {
      return `${tamanho} B`;
    }

    if (tamanho < 1024 * 1024) {
      return `${(tamanho / 1024).toFixed(1)} KiB`;
    }

    return `${(tamanho / (1024 * 1024)).toFixed(1)} MiB`;
  }

  function iconePorMime(mime, nome = '') {
    if (TIPOS_ANEXO[mime]?.icone) {
      return TIPOS_ANEXO[mime].icone;
    }

    const extensao = extensaoArquivo(nome);

    if (extensao === '.pdf') {
      return 'bi-file-earmark-pdf';
    }

    if (['.png', '.jpg', '.jpeg'].includes(extensao)) {
      return 'bi-file-earmark-image';
    }

    return 'bi-file-earmark';
  }

  function validarMetadadosArquivo(arquivo) {
    if (arquivo.size <= 0) {
      throw new Error('O arquivo está vazio.');
    }

    if (arquivo.size > MAX_TAMANHO_ANEXO) {
      throw new Error('O arquivo excede o limite de 10 MiB.');
    }

    const extensao = extensaoArquivo(arquivo.name);
    const extensoesPermitidas = Object.values(TIPOS_ANEXO)
      .flatMap((tipo) => tipo.extensoes);

    if (!extensoesPermitidas.includes(extensao)) {
      throw new Error('Formato não permitido. Use PDF, PNG, JPG ou JPEG.');
    }
  }

  async function detectarTipoLocal(arquivo) {
    const bytes = new Uint8Array(
      await arquivo.slice(0, 16).arrayBuffer()
    );

    const ehPdf =
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46;

    if (ehPdf) {
      return 'application/pdf';
    }

    const ehPng =
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;

    if (ehPng) {
      return 'image/png';
    }

    const ehJpeg =
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff;

    if (ehJpeg) {
      return 'image/jpeg';
    }

    return null;
  }

  function confirmarImagemCarregavel(url) {
    return new Promise((resolve, reject) => {
      const imagem = new Image();
      imagem.onload = () => resolve();
      imagem.onerror = () => reject(
        new Error('A imagem parece estar corrompida.')
      );
      imagem.src = url;
    });
  }

  async function prepararItem(item) {
    validarMetadadosArquivo(item.arquivo);

    const mimeDetectado = await detectarTipoLocal(item.arquivo);

    if (!mimeDetectado) {
      throw new Error('Não foi possível reconhecer o formato real do arquivo.');
    }

    // File.type é apenas uma pista do navegador. O servidor valida de novo.
    if (item.arquivo.type && item.arquivo.type !== mimeDetectado) {
      throw new Error(
        'O conteúdo do arquivo não corresponde ao tipo informado pelo navegador.'
      );
    }

    const extensao = extensaoArquivo(item.arquivo.name);

    if (!TIPOS_ANEXO[mimeDetectado].extensoes.includes(extensao)) {
      throw new Error('A extensão do arquivo não corresponde ao conteúdo.');
    }

    item.mimeDetectado = mimeDetectado;

    if (mimeDetectado.startsWith('image/')) {
      item.previewUrl = URL.createObjectURL(item.arquivo);
      await confirmarImagemCarregavel(item.previewUrl);
    }
  }

  function estadoItemHtml(item, rotuloPronto) {
    if (item.status === 'preparando') {
      return `
        <span class="anexo-status">
          <i class="bi bi-arrow-repeat anexo-status-spinner" aria-hidden="true"></i>
          Preparando arquivo…
        </span>
      `;
    }

    if (item.status === 'erro') {
      return `
        <span class="anexo-status erro">
          <i class="bi bi-exclamation-circle" aria-hidden="true"></i>
          ${escapar(item.erro || 'Arquivo inválido.')}
        </span>
      `;
    }

    if (item.status === 'enviando') {
      const percentual = Math.max(
        0,
        Math.min(100, Math.round(item.progresso * 100))
      );

      return `
        <span class="anexo-status">
          <i class="bi bi-arrow-repeat anexo-status-spinner" aria-hidden="true"></i>
          Enviando… ${percentual}%
        </span>
        <div class="anexo-progresso" aria-hidden="true">
          <div class="anexo-progresso-barra" style="width: ${percentual}%"></div>
        </div>
      `;
    }

    if (item.status === 'processando') {
      return `
        <span class="anexo-status">
          <i class="bi bi-arrow-repeat anexo-status-spinner" aria-hidden="true"></i>
          Validando no servidor…
        </span>
      `;
    }

    return `
      <span class="anexo-status pronto">
        <i class="bi bi-check-circle-fill" aria-hidden="true"></i>
        ${escapar(rotuloPronto)}
      </span>
    `;
  }

  function criarGerenciadorSelecao({
    input,
    lista,
    botaoAbrir,
    erro,
    aoAlterar,
    rotuloPronto = 'Pronto para enviar',
  }) {
    let itens = [];
    let sequencia = 0;
    let habilitadoExterno = true;
    let enviando = false;

    function estado() {
      return {
        quantidade: itens.length,
        temAnexos: itens.length > 0,
        preparando: itens.some((item) => item.status === 'preparando'),
        comErro: itens.some((item) => item.status === 'erro'),
        enviando: itens.some((item) => item.status === 'enviando'),
        processando: itens.some((item) => item.status === 'processando'),
        bloqueiaEnvio: itens.some((item) =>
          ['preparando', 'erro', 'enviando', 'processando'].includes(item.status)
        ),
      };
    }

    function arquivos() {
      return itens.map((item) => item.arquivo);
    }

    function atualizarControles() {
      const podeAbrir =
        habilitadoExterno &&
        !enviando &&
        itens.length < MAX_ANEXOS;

      if (botaoAbrir) {
        botaoAbrir.disabled = !podeAbrir;
      }

      if (input) {
        input.disabled = !podeAbrir;
      }
    }

    function renderizar() {
      if (!lista) {
        atualizarControles();
        return;
      }

      if (!itens.length) {
        lista.hidden = true;
        lista.innerHTML = '';
        atualizarControles();
        return;
      }

      lista.hidden = false;
      lista.innerHTML = itens.map((item) => {
        const preview = item.previewUrl
          ? `
            <img
              src="${escaparAtributo(item.previewUrl)}"
              alt=""
            >
          `
          : `
            <i
              class="bi ${iconePorMime(
                item.mimeDetectado || item.arquivo.type,
                item.arquivo.name
              )}"
              aria-hidden="true"
            ></i>
          `;

        return `
          <article class="anexo-selecionado ${
            item.status === 'erro' ? 'tem-erro' : ''
          }">
            <div class="anexo-preview" aria-hidden="true">
              ${preview}
            </div>

            <div class="anexo-dados">
              <strong
                class="anexo-nome"
                title="${escaparAtributo(item.arquivo.name)}"
              >
                ${escapar(item.arquivo.name)}
              </strong>

              <span class="anexo-meta">
                ${escapar(formatarTamanhoArquivo(item.arquivo.size))}
              </span>

              ${estadoItemHtml(item, rotuloPronto)}
            </div>

            <button
              type="button"
              class="anexo-remover"
              data-remover-anexo="${item.id}"
              aria-label="Remover ${escaparAtributo(item.arquivo.name)}"
              title="Remover anexo"
              ${enviando ? 'disabled' : ''}
            >
              <i class="bi bi-x-lg" aria-hidden="true"></i>
            </button>
          </article>
        `;
      }).join('');

      atualizarControles();
    }

    function notificar() {
      renderizar();
      aoAlterar?.(estado());
    }

    async function adicionar(novosArquivos) {
      if (!habilitadoExterno || enviando || !novosArquivos.length) {
        return;
      }

      if (erro) {
        erro.textContent = '';
      }

      if (itens.length + novosArquivos.length > MAX_ANEXOS) {
        if (erro) {
          erro.textContent =
            `Você pode anexar no máximo ${MAX_ANEXOS} arquivos.`;
        }
        return;
      }

      const existentes = new Set(
        itens.map(({ arquivo }) => chaveArquivo(arquivo))
      );

      const adicionados = [];

      for (const arquivo of novosArquivos) {
        const chave = chaveArquivo(arquivo);

        if (existentes.has(chave)) {
          if (erro) {
            erro.textContent = `O arquivo "${arquivo.name}" já foi selecionado.`;
          }
          continue;
        }

        existentes.add(chave);

        const item = {
          id: ++sequencia,
          arquivo,
          mimeDetectado: null,
          status: 'preparando',
          progresso: 0,
          previewUrl: null,
          erro: null,
        };

        itens.push(item);
        adicionados.push(item);
      }

      notificar();

      await Promise.allSettled(
        adicionados.map(async (item) => {
          try {
            await prepararItem(item);
            item.status = 'pronto';
            item.erro = null;
          } catch (falha) {
            if (item.previewUrl) {
              URL.revokeObjectURL(item.previewUrl);
              item.previewUrl = null;
            }

            item.status = 'erro';
            item.erro = falha?.message || 'Arquivo inválido.';
          }
        })
      );

      notificar();
    }

    function remover(id) {
      if (enviando) {
        return;
      }

      const indice = itens.findIndex((item) => item.id === id);
      if (indice === -1) {
        return;
      }

      const [removido] = itens.splice(indice, 1);

      if (removido.previewUrl) {
        URL.revokeObjectURL(removido.previewUrl);
      }

      if (erro) {
        erro.textContent = '';
      }

      notificar();
    }

    function marcarEnvioIniciado() {
      enviando = true;

      itens.forEach((item) => {
        if (item.status !== 'erro') {
          item.status = 'enviando';
          item.progresso = 0;
        }
      });

      notificar();
    }

    function atualizarProgresso(proporcao) {
      const valor = Math.max(0, Math.min(1, Number(proporcao) || 0));
      const concluido = valor >= 1;

      itens.forEach((item) => {
        if (item.status === 'erro') {
          return;
        }

        item.progresso = valor;
        item.status = concluido ? 'processando' : 'enviando';
      });

      renderizar();
    }

    function restaurarAposFalha() {
      enviando = false;

      itens.forEach((item) => {
        if (item.status !== 'erro') {
          item.status = 'pronto';
          item.progresso = 0;
        }
      });

      notificar();
    }

    function liberarPreviews() {
      itens.forEach((item) => {
        if (item.previewUrl) {
          URL.revokeObjectURL(item.previewUrl);
          item.previewUrl = null;
        }
      });
    }

    function limpar() {
      liberarPreviews();
      itens = [];
      enviando = false;

      if (input) {
        input.value = '';
      }

      notificar();
    }

    function definirHabilitado(valor) {
      habilitadoExterno = Boolean(valor);
      atualizarControles();
    }

    function abrirSeletor() {
      if (!input || botaoAbrir?.disabled) {
        return;
      }
      input.click();
    }

    function aoEscolherArquivos() {
      const selecionados = Array.from(input?.files ?? []);

      if (input) {
        // Permite escolher o mesmo arquivo novamente depois de removê-lo.
        input.value = '';
      }

      void adicionar(selecionados);
    }

    function aoClicarLista(evento) {
      const botao = evento.target.closest('[data-remover-anexo]');
      if (!botao) {
        return;
      }

      remover(Number(botao.dataset.removerAnexo));
    }

    botaoAbrir?.addEventListener('click', abrirSeletor);
    input?.addEventListener('change', aoEscolherArquivos);
    lista?.addEventListener('click', aoClicarLista);
    global.addEventListener('beforeunload', liberarPreviews);

    renderizar();

    return Object.freeze({
      adicionar,
      arquivos,
      estado,
      limpar,
      marcarEnvioIniciado,
      atualizarProgresso,
      restaurarAposFalha,
      definirHabilitado,
      renderizar,
    });
  }

  async function baixarAnexo(anexo, botao, apiClient) {
    if (!apiClient?.blob) {
      throw new Error('Cliente HTTP de download não configurado.');
    }

    if (botao?.disabled) {
      return;
    }

    const icone = botao?.querySelector('i');

    if (botao) {
      botao.disabled = true;
      botao.classList.add('carregando');
    }

    if (icone) {
      icone.className = 'bi bi-arrow-repeat';
    }

    try {
      const blob = await apiClient.blob(`/anexos/${anexo.id}`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = anexo.nomeArquivo || 'anexo';

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      if (botao) {
        botao.disabled = false;
        botao.classList.remove('carregando');
      }

      if (icone) {
        icone.className = 'bi bi-download';
      }
    }
  }

  function renderizarPersistidos(container, anexos, apiClient) {
    if (!container) {
      return;
    }

    const lista = Array.isArray(anexos) ? anexos : [];

    container.innerHTML = lista.map((anexo) => `
      <article class="anexo-persistido">
        <span class="anexo-persistido-icone" aria-hidden="true">
          <i class="bi ${iconePorMime(anexo.tipoMime, anexo.nomeArquivo)}"></i>
        </span>

        <span class="anexo-persistido-dados">
          <strong title="${escaparAtributo(anexo.nomeArquivo)}">
            ${escapar(anexo.nomeArquivo)}
          </strong>
          <span>${escapar(formatarTamanhoArquivo(anexo.tamanho))}</span>
        </span>

        <button
          type="button"
          class="anexo-persistido-baixar"
          data-baixar-anexo="${escaparAtributo(anexo.id)}"
          aria-label="Baixar ${escaparAtributo(anexo.nomeArquivo)}"
          title="Baixar anexo"
        >
          <i class="bi bi-download" aria-hidden="true"></i>
        </button>
      </article>
    `).join('');

    container
      .querySelectorAll('[data-baixar-anexo]')
      .forEach((botao) => {
        botao.addEventListener('click', () => {
          const anexo = lista.find(
            (item) => String(item.id) === botao.dataset.baixarAnexo
          );

          if (!anexo) {
            return;
          }

          void baixarAnexo(anexo, botao, apiClient)
            .catch((erro) => {
              alert(erro?.message || 'Não foi possível baixar o anexo.');
            });
        });
      });
  }

  global.ArquipAnexos = Object.freeze({
    MAX_ANEXOS,
    MAX_TAMANHO_ANEXO,
    TIPOS_ANEXO,
    criarGerenciadorSelecao,
    formatarTamanhoArquivo,
    iconePorMime,
    renderizarPersistidos,
  });
})(window);
