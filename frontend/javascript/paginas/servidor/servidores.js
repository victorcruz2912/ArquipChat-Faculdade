// servidores.js — listagem + gestão administrativa de servidores.
if (!protegerPagina()) {
  throw new Error("redirecionando para login");
}

if (typeof Autorizar === "function") {
  Autorizar("servidor", "admin");
}

const eu =
  typeof usuarioAtual === "function"
    ? usuarioAtual()
    : null;

const estado = {
  servidores: [],
  nucleos: [],
  selecionado: null,
  meuPerfil: null,
  nucleoSelecionadoEquipe: null,
  candidatoTitularId: null,

  afastamentos: [],
  afastamentoEditando: null,
  podeGerenciarAfastamentos: false,
};

const PAPEL_ROTULO = {
  titular: "Titular",
  suplente: "Suplente",
  atendente: "Atendente",
};

const DISP_ROTULO = {
  disponivel: "Disponível",
  ocupado: "Ocupado",
  ausente: "Ausente",
};

const DISP_CLASSE = {
  disponivel: "badge-verde",
  ocupado: "badge-ambar",
  ausente: "badge-cinza",
};

const listaServidores =
  document.getElementById("listaServidores");

const estadoCarregando =
  document.getElementById("estadoCarregando");

const estadoVazio =
  document.getElementById("estadoVazio");

const filtroBusca =
  document.getElementById("filtroBusca");

const filtroNucleo =
  document.getElementById("filtroNucleo");

const filtroSituacao =
  document.getElementById("filtroSituacao");

const filtroDisponibilidade =
  document.getElementById("filtroDisponibilidade");

const btnNovoServidor =
  document.getElementById("btnNovoServidor");

const listaEquipes =
  document.getElementById("listaEquipes");

const painelGerenciarEl =
  document.getElementById("painelGerenciarServidor");

const painelGerenciar =
  painelGerenciarEl && window.bootstrap
    ? new bootstrap.Offcanvas(painelGerenciarEl)
    : null;

const painelEquipeEl =
  document.getElementById("painelGerenciarEquipe");

const painelEquipe =
  painelEquipeEl && window.bootstrap
    ? new bootstrap.Offcanvas(painelEquipeEl)
    : null;

iniciar();

async function iniciar() {
  registrarEventos();

  try {
    const [servidores, nucleos] =
      await Promise.all([
        api.get("/servidores"),
        api.get("/nucleos"),
      ]);

    estado.servidores = servidores;
    estado.nucleos = nucleos;

    // AC-010: admin pode não possuir perfil Servidor.
    try {
      estado.meuPerfil =
        await api.get("/servidores/eu");
    } catch {
      estado.meuPerfil = null;
    }

    popularFiltroNucleos();
    aplicarNucleoDaUrl();
    renderizarTudo();

    if (estadoCarregando) {
      estadoCarregando.hidden = true;
    }
  } catch (erro) {
    if (estadoCarregando) {
      estadoCarregando.textContent =
        erro?.message ||
        "Não foi possível carregar os servidores.";
    }
  }
}

function registrarEventos() {
  filtroBusca?.addEventListener(
    "input",
    renderizarLista
  );

  filtroNucleo?.addEventListener(
    "change",
    () => {
      renderizarLista();
      atualizarDestaqueNucleos();
    }
  );

  filtroSituacao?.addEventListener(
    "change",
    renderizarLista
  );

  filtroDisponibilidade?.addEventListener(
    "change",
    renderizarLista
  );

  if (eu?.nivel === "admin" && btnNovoServidor) {
    btnNovoServidor.hidden = false;
    btnNovoServidor.addEventListener(
      "click",
      abrirCadastroServidor
    );
  }

  document
    .getElementById("btnSalvarServidor")
    ?.addEventListener(
      "click",
      salvarServidorSelecionado
    );

  document
    .getElementById("btnAlternarAtivo")
    ?.addEventListener(
      "click",
      alternarSituacaoServidor
    );

  const modal =
    document.getElementById("modalNovoServidor");

  document
    .getElementById("btnCancelarNovoServidor")
    ?.addEventListener(
      "click",
      () => modal?.close()
    );

  document
    .getElementById("btnFecharNovoServidor")
    ?.addEventListener(
      "click",
      () => modal?.close()
    );

  document
    .getElementById("formNovoServidor")
    ?.addEventListener(
      "submit",
      criarNovoServidor
    );

  document
    .getElementById("btnNovoAfastamento")
    ?.addEventListener(
      "click",
      abrirNovoAfastamento
    );

  const modalAfastamento =
    document.getElementById(
      "modalAfastamento"
    );

  document
    .getElementById(
      "btnFecharModalAfastamento"
    )
    ?.addEventListener(
      "click",
      () => modalAfastamento?.close()
    );

  document
    .getElementById(
      "btnCancelarModalAfastamento"
    )
    ?.addEventListener(
      "click",
      () => modalAfastamento?.close()
    );

  document
    .getElementById("formAfastamento")
    ?.addEventListener(
      "submit",
      salvarAfastamento
    );

  document
    .getElementById("btnVincularServidorEquipe")
    ?.addEventListener(
      "click",
      abrirDialogoVincularServidor
    );

  const modalVinculo =
    document.getElementById("modalVincularServidorEquipe");

  document
    .getElementById("btnFecharVincularServidorEquipe")
    ?.addEventListener(
      "click",
      () => modalVinculo?.close()
    );

  document
    .getElementById("btnCancelarVincularServidorEquipe")
    ?.addEventListener(
      "click",
      () => modalVinculo?.close()
    );

  document
    .getElementById("formVincularServidorEquipe")
    ?.addEventListener(
      "submit",
      vincularServidorNaEquipe
    );

  const modalTransferencia =
    document.getElementById("modalTransferirTitularidade");

  document
    .getElementById("btnFecharTransferirTitularidade")
    ?.addEventListener(
      "click",
      () => modalTransferencia?.close()
    );

  document
    .getElementById("btnCancelarTransferirTitularidade")
    ?.addEventListener(
      "click",
      () => modalTransferencia?.close()
    );

  document
    .getElementById("formTransferirTitularidade")
    ?.addEventListener(
      "submit",
      transferirTitularidade
    );
}

function renderizarTudo() {
  renderizarResumo();
  renderizarLista();
  renderizarEquipes();
}

function renderizarResumo() {
  const cont =
    document.getElementById("resumoServidores");

  if (!cont) {
    return;
  }

  const ativos =
    estado.servidores.filter(
      (servidor) => servidor.ativo
    ).length;

  const disponiveis =
    estado.servidores.filter(
      (servidor) =>
        servidor.ativo &&
        servidor.disponibilidade === "disponivel"
    ).length;

  const ausentes =
    estado.servidores.filter(
      (servidor) =>
        servidor.ativo &&
        servidor.disponibilidade === "ausente"
    ).length;

  const inativos =
    estado.servidores.length - ativos;

  const cards = [
    {
      rotulo: "Servidores",
      valor: estado.servidores.length,
      cor: "azul",
      icone: "bi-people",
    },
    {
      rotulo: "Ativos",
      valor: ativos,
      cor: "verde",
      icone: "bi-person-check",
    },
    {
      rotulo: "Disponíveis",
      valor: disponiveis,
      cor: "azul",
      icone: "bi-broadcast",
    },
    {
      rotulo: inativos > 0 ? "Inativos" : "Ausentes",
      valor: inativos > 0 ? inativos : ausentes,
      cor: inativos > 0 ? "cinza" : "ambar",
      icone:
        inativos > 0
          ? "bi-person-x"
          : "bi-moon",
    },
  ];

  cont.innerHTML =
    cards
      .map(
        (card) => `
          <div class="resumo-card resumo-${card.cor}">
            <div class="resumo-icone">
              <i class="bi ${card.icone}"></i>
            </div>
            <div class="resumo-texto">
              <span class="resumo-valor">${card.valor}</span>
              <span class="resumo-rotulo">${card.rotulo}</span>
            </div>
          </div>
        `
      )
      .join("");
}

function popularFiltroNucleos() {
  if (!filtroNucleo) {
    return;
  }

  const opcoes =
    estado.nucleos
      .slice()
      .sort((a, b) =>
        String(a.sigla ?? "")
          .localeCompare(
            String(b.sigla ?? ""),
            "pt-BR"
          )
      )
      .map(
        (nucleo) =>
          `<option value="${nucleo.id}">${escapar(
            nucleo.sigla ?? nucleo.nome ?? ""
          )}</option>`
      )
      .join("");

  filtroNucleo.insertAdjacentHTML(
    "beforeend",
    opcoes
  );
}

function aplicarNucleoDaUrl() {
  if (!filtroNucleo) {
    return;
  }

  const id =
    new URLSearchParams(
      window.location.search
    ).get("nucleo");

  if (!id) {
    return;
  }

  const existeOpcao =
    Array.from(filtroNucleo.options).some(
      (opcao) => opcao.value === id
    );

  if (existeOpcao) {
    filtroNucleo.value = id;
  }
}

function renderizarEquipes() {
  if (!listaEquipes) {
    return;
  }

  listaEquipes.innerHTML = "";

  for (const nucleo of estado.nucleos) {
    const equipe =
      nucleo.servidores ?? [];

    const titular =
      equipe.find(
        (vinculo) =>
          vinculo.papel === "titular"
      );

    const suplente =
      equipe.find(
        (vinculo) =>
          vinculo.papel === "suplente"
      );

    const totalAtendentes =
      equipe.filter(
        (vinculo) =>
          vinculo.papel === "atendente"
      ).length;

    const nomeDo =
      (vinculo) =>
        vinculo?.servidor
          ?.usuario?.nome ??
        "Não definido";

    const card =
      document.createElement("article");

    card.className =
      `nucleo-card nucleo-card-filtro ${
        nucleo.ativo ? "" : "inativo"
      }`;

    card.dataset.nucleoId =
      String(nucleo.id);

    card.innerHTML = `
      <div class="nucleo-cabecalho">
        <div class="nucleo-titulo">
          <strong>${escapar(
            nucleo.sigla ?? ""
          )}</strong>
          <span>${escapar(
            nucleo.nome ?? ""
          )}</span>
        </div>

        <span class="badge ${
          nucleo.ativo
            ? "badge-verde"
            : "badge-cinza"
        }">
          ${
            nucleo.ativo
              ? "Ativo"
              : "Inativo"
          }
        </span>
      </div>

      <div class="nucleo-equipe-resumo">
        <div class="nucleo-equipe-dado">
          <span>Titular</span>
          <strong title="${escapar(
            nomeDo(titular)
          )}">
            ${escapar(nomeDo(titular))}
          </strong>
        </div>

        <div class="nucleo-equipe-dado">
          <span>Suplente</span>
          <strong title="${escapar(
            nomeDo(suplente)
          )}">
            ${escapar(nomeDo(suplente))}
          </strong>
        </div>

        <div class="nucleo-equipe-dado">
          <span>Atendentes</span>
          <strong>${totalAtendentes}</strong>
        </div>

        <div class="nucleo-equipe-dado">
          <span>Equipe total</span>
          <strong>${equipe.length}</strong>
        </div>
      </div>

      <div class="nucleo-card-acoes">
        <button
          type="button"
          class="nucleo-card-acao"
          data-acao="filtrar"
        >
          <i class="bi bi-funnel"></i>
          Filtrar servidores
        </button>

        <button
          type="button"
          class="nucleo-card-acao primaria"
          data-acao="equipe"
        >
          <i class="bi bi-people"></i>
          ${
            eu?.nivel === "admin"
              ? "Gerenciar equipe"
              : "Ver equipe"
          }
        </button>
      </div>
    `;

    card
      .querySelector('[data-acao="filtrar"]')
      ?.addEventListener(
        "click",
        () => aplicarFiltroNucleo(nucleo.id)
      );

    card
      .querySelector('[data-acao="equipe"]')
      ?.addEventListener(
        "click",
        () => abrirGerenciamentoEquipe(nucleo.id)
      );

    listaEquipes.appendChild(card);
  }

  atualizarDestaqueNucleos();
}

function aplicarFiltroNucleo(nucleoId) {
  if (!filtroNucleo) {
    return;
  }

  filtroNucleo.value =
    String(nucleoId);

  renderizarLista();
  atualizarDestaqueNucleos();

  document
    .querySelector(".painel-servidores")
    ?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
}

function atualizarDestaqueNucleos() {
  if (!listaEquipes) {
    return;
  }

  const nucleoSelecionado =
    filtroNucleo?.value ?? "";

  listaEquipes
    .querySelectorAll(".nucleo-card-filtro")
    .forEach((card) => {
      card.classList.toggle(
        "ativo-filtro",
        !!nucleoSelecionado &&
          card.dataset.nucleoId === nucleoSelecionado
      );
    });
}


function abrirGerenciamentoEquipe(nucleoId) {
  const nucleo =
    estado.nucleos.find(
      (item) =>
        item.id === nucleoId
    );

  if (!nucleo) {
    return;
  }

  estado.nucleoSelecionadoEquipe =
    nucleo;

  setTexto(
    "siglaGerenciarEquipe",
    nucleo.sigla ?? "Núcleo"
  );

  setTexto(
    "tituloGerenciarEquipe",
    nucleo.nome ?? "Equipe do núcleo"
  );

  setTexto(
    "descricaoGerenciarEquipe",
    nucleo.ativo
      ? "Núcleo ativo"
      : "Núcleo inativo — alterações estruturais estão bloqueadas."
  );

  const textoModo =
    document.getElementById(
      "textoModoEquipe"
    );

  if (textoModo) {
    textoModo.textContent =
      eu?.nivel === "admin"
        ? "Gerencie vínculos e papéis da equipe."
        : "Modo consulta: você pode visualizar a composição da equipe.";
  }

  const btnVincular =
    document.getElementById(
      "btnVincularServidorEquipe"
    );

  if (btnVincular) {
    btnVincular.hidden =
      eu?.nivel !== "admin" ||
      !nucleo.ativo;
  }

  limparMensagemEquipe();
  renderizarEquipeGerenciamento();
  painelEquipe?.show();
}

function renderizarEquipeGerenciamento() {
  const cont =
    document.getElementById(
      "listaEquipeGerenciamento"
    );

  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (!cont || !nucleo) {
    return;
  }

  const equipe =
    (nucleo.servidores ?? [])
      .slice()
      .sort((a, b) => {
        const ordem = {
          titular: 0,
          suplente: 1,
          atendente: 2,
        };

        const porPapel =
          (ordem[a.papel] ?? 9) -
          (ordem[b.papel] ?? 9);

        if (porPapel !== 0) {
          return porPapel;
        }

        return String(
          a.servidor?.usuario?.nome ?? ""
        ).localeCompare(
          String(
            b.servidor?.usuario?.nome ?? ""
          ),
          "pt-BR"
        );
      });

  if (!equipe.length) {
    cont.innerHTML = `
      <div class="equipe-vazia">
        Nenhum servidor está vinculado a este núcleo.
      </div>
    `;
    return;
  }

  cont.innerHTML = "";

  for (const vinculo of equipe) {
    const servidor =
      vinculo.servidor ?? {};

    const nome =
      servidor.usuario?.nome ??
      `Servidor #${vinculo.servidorId}`;

    const detalhe =
      [
        servidor.cargo,
        DISP_ROTULO[
          servidor.disponibilidade
        ],
      ]
        .filter(Boolean)
        .join(" · ");

    const membro =
      document.createElement("div");

    membro.className =
      `equipe-membro ${
        servidor.ativo === false
          ? "inativo"
          : ""
      }`;

    const podeGerenciar =
      eu?.nivel === "admin" &&
      nucleo.ativo &&
      servidor.ativo !== false;

    const papelControle =
      vinculo.papel === "titular"
        ? `
          <div class="equipe-papel-fixo">
            <span>Papel</span>
            <span class="papel papel-titular equipe-consulta-papel">
              Titular
            </span>
          </div>
        `
        : eu?.nivel === "admin"
          ? `
            <div class="equipe-papel-controle">
              <label for="papel-${nucleo.id}-${servidor.id}">
                Papel
              </label>
              <select
                id="papel-${nucleo.id}-${servidor.id}"
                data-papel-servidor="${servidor.id}"
                ${podeGerenciar ? "" : "disabled"}
              >
                ${opcoesPapel(vinculo.papel)}
              </select>
            </div>
          `
          : `
            <div class="equipe-papel-fixo">
              <span>Papel</span>
              <span class="papel papel-${vinculo.papel} equipe-consulta-papel">
                ${escapar(
                  PAPEL_ROTULO[vinculo.papel] ??
                  vinculo.papel
                )}
              </span>
            </div>
          `;

    const acoes =
      eu?.nivel === "admin"
        ? `
          <div class="equipe-membro-acoes">
            ${
              vinculo.papel === "titular"
                ? `
                  <button
                    type="button"
                    class="btn-acao-equipe"
                    data-transferir-titular="${servidor.id}"
                    ${nucleo.ativo ? "" : "disabled"}
                  >
                    <i class="bi bi-arrow-left-right"></i>
                    Transferir
                  </button>
                `
                : `
                  <button
                    type="button"
                    class="btn-acao-equipe perigo"
                    data-remover-servidor="${servidor.id}"
                  >
                    <i class="bi bi-person-dash"></i>
                    Remover
                  </button>
                `
            }
          </div>
        `
        : "";

    membro.innerHTML = `
      <div class="equipe-membro-identidade">
        <div class="servidor-avatar">
          ${iniciais(nome)}
        </div>

        <div class="equipe-membro-identidade-texto">
          <strong>${escapar(nome)}</strong>
          <span>
            ${escapar(
              detalhe ||
              (
                servidor.ativo === false
                  ? "Servidor inativo"
                  : "Servidor ativo"
              )
            )}
          </span>
        </div>
      </div>

      ${papelControle}
      ${acoes}
    `;

    const selectPapel =
      membro.querySelector(
        `[data-papel-servidor="${servidor.id}"]`
      );

    selectPapel?.addEventListener(
      "change",
      (evento) =>
        alterarPapelEquipe(
          servidor.id,
          vinculo.papel,
          evento.currentTarget.value
        )
    );

    membro
      .querySelector(
        `[data-remover-servidor="${servidor.id}"]`
      )
      ?.addEventListener(
        "click",
        () =>
          removerServidorDaEquipe(
            servidor.id
          )
      );

    membro
      .querySelector(
        `[data-transferir-titular="${servidor.id}"]`
      )
      ?.addEventListener(
        "click",
        () =>
          abrirDialogoTransferencia()
      );

    cont.appendChild(membro);
  }
}

function opcoesPapel(papelAtual) {
  return [
    ["atendente", "Atendente"],
    ["suplente", "Suplente"],
    ["titular", "Titular"],
  ]
    .map(
      ([valor, rotulo]) => `
        <option
          value="${valor}"
          ${
            valor === papelAtual
              ? "selected"
              : ""
          }
        >
          ${rotulo}
        </option>
      `
    )
    .join("");
}

async function alterarPapelEquipe(
  servidorId,
  papelAnterior,
  novoPapel
) {
  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin" ||
    novoPapel === papelAnterior
  ) {
    return;
  }

  /*
   * Se já existe titular, escolher "Titular" para outro
   * servidor significa transferência, não PATCH comum.
   */
  const titularAtual =
    (nucleo.servidores ?? []).find(
      (vinculo) =>
        vinculo.papel === "titular"
    );

  if (
    novoPapel === "titular" &&
    titularAtual &&
    titularAtual.servidorId !== servidorId
  ) {
    estado.candidatoTitularId =
      servidorId;

    abrirDialogoTransferencia(
      servidorId
    );

    renderizarEquipeGerenciamento();
    return;
  }

  limparMensagemEquipe();

  try {
    await api.patch(
      `/nucleos/${nucleo.id}/servidores/${servidorId}`,
      {
        papel: novoPapel,
      }
    );

    await recarregarDadosMantendoEquipe(
      nucleo.id
    );

    mostrarMensagemEquipe(
      "Papel atualizado com sucesso.",
      "sucesso"
    );
  } catch (erro) {
    renderizarEquipeGerenciamento();

    mostrarMensagemEquipe(
      erro?.message ||
        "Não foi possível alterar o papel.",
      "erro"
    );
  }
}

function abrirDialogoVincularServidor() {
  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin" ||
    !nucleo.ativo
  ) {
    return;
  }

  const vinculados =
    new Set(
      (nucleo.servidores ?? [])
        .map(
          (vinculo) =>
            vinculo.servidorId
        )
    );

  const candidatos =
    estado.servidores
      .filter(
        (servidor) =>
          servidor.ativo &&
          !vinculados.has(
            servidor.id
          )
      )
      .sort(
        (a, b) =>
          String(
            a.usuario?.nome ?? ""
          ).localeCompare(
            String(
              b.usuario?.nome ?? ""
            ),
            "pt-BR"
          )
      );

  const select =
    document.getElementById(
      "vincularServidorId"
    );

  if (!select) {
    return;
  }

  select.innerHTML =
    candidatos.length
      ? candidatos
          .map(
            (servidor) => `
              <option value="${servidor.id}">
                ${escapar(
                  servidor.usuario?.nome ??
                  `Servidor #${servidor.id}`
                )}
              </option>
            `
          )
          .join("")
      : `
        <option value="">
          Nenhum servidor ativo disponível
        </option>
      `;

  select.disabled =
    !candidatos.length;

  setTexto(
    "textoVincularServidorEquipe",
    `Adicionar servidor ao núcleo ${
      nucleo.sigla ?? nucleo.nome ?? ""
    }.`
  );

  const temTitular =
    (nucleo.servidores ?? [])
      .some(
        (vinculo) =>
          vinculo.papel === "titular"
      );

  const papelSelect =
    document.getElementById(
      "vincularPapel"
    );

  const titularOption =
    papelSelect
      ?.querySelector(
        'option[value="titular"]'
      );

  if (titularOption) {
    titularOption.disabled =
      temTitular;
  }

  if (
    papelSelect?.value === "titular" &&
    temTitular
  ) {
    papelSelect.value =
      "atendente";
  }

  setTexto(
    "ajudaPapelVinculo",
    temTitular
      ? "A vaga de titular já está ocupada. Use Transferir titularidade para trocar a chefia."
      : "Este núcleo ainda não possui titular; a opção Titular está disponível."
  );

  const erro =
    document.getElementById(
      "erroVincularServidorEquipe"
    );

  if (erro) {
    erro.textContent = "";
  }

  document
    .getElementById(
      "modalVincularServidorEquipe"
    )
    ?.showModal();
}

async function vincularServidorNaEquipe(
  evento
) {
  evento.preventDefault();

  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin"
  ) {
    return;
  }

  const servidorId =
    Number(
      document.getElementById(
        "vincularServidorId"
      )?.value
    );

  const papel =
    document.getElementById(
      "vincularPapel"
    )?.value;

  const erro =
    document.getElementById(
      "erroVincularServidorEquipe"
    );

  if (
    !servidorId ||
    !papel
  ) {
    if (erro) {
      erro.textContent =
        "Selecione servidor e papel.";
    }
    return;
  }

  const submit =
    evento.submitter;

  if (submit) {
    submit.disabled = true;
  }

  try {
    await api.post(
      `/nucleos/${nucleo.id}/servidores`,
      {
        servidorId,
        papel,
      }
    );

    document
      .getElementById(
        "modalVincularServidorEquipe"
      )
      ?.close();

    await recarregarDadosMantendoEquipe(
      nucleo.id
    );

    mostrarMensagemEquipe(
      "Servidor vinculado com sucesso.",
      "sucesso"
    );
  } catch (falha) {
    if (erro) {
      erro.textContent =
        falha?.message ||
        "Não foi possível vincular o servidor.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
    }
  }
}

async function removerServidorDaEquipe(
  servidorId
) {
  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin"
  ) {
    return;
  }

  const vinculo =
    (nucleo.servidores ?? [])
      .find(
        (item) =>
          item.servidorId ===
          servidorId
      );

  const nome =
    vinculo?.servidor
      ?.usuario?.nome ??
    "este servidor";

  if (
    !confirm(
      `Remover ${nome} da equipe de ${
        nucleo.sigla ?? nucleo.nome
      }?`
    )
  ) {
    return;
  }

  limparMensagemEquipe();

  try {
    await api.del(
      `/nucleos/${nucleo.id}/servidores/${servidorId}`
    );

    await recarregarDadosMantendoEquipe(
      nucleo.id
    );

    mostrarMensagemEquipe(
      "Servidor removido da equipe.",
      "sucesso"
    );
  } catch (erro) {
    mostrarMensagemEquipe(
      erro?.message ||
        "Não foi possível remover o servidor.",
      "erro"
    );
  }
}

function abrirDialogoTransferencia(
  candidatoId = null
) {
  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin" ||
    !nucleo.ativo
  ) {
    return;
  }

  const titularAtual =
    (nucleo.servidores ?? [])
      .find(
        (vinculo) =>
          vinculo.papel === "titular"
      );

  if (!titularAtual) {
    mostrarMensagemEquipe(
      "Este núcleo não possui titular atual. Regularize a titularidade atribuindo o papel Titular a um servidor.",
      "erro"
    );
    return;
  }

  const candidatos =
    (nucleo.servidores ?? [])
      .filter(
        (vinculo) =>
          vinculo.servidorId !==
            titularAtual.servidorId &&
          vinculo.servidor?.ativo
      )
      .sort(
        (a, b) =>
          String(
            a.servidor?.usuario?.nome ??
            ""
          ).localeCompare(
            String(
              b.servidor?.usuario?.nome ??
              ""
            ),
            "pt-BR"
          )
      );

  const select =
    document.getElementById(
      "novoTitularServidorId"
    );

  if (!select) {
    return;
  }

  select.innerHTML =
    candidatos.length
      ? candidatos
          .map(
            (vinculo) => `
              <option
                value="${vinculo.servidorId}"
                ${
                  Number(candidatoId) ===
                  vinculo.servidorId
                    ? "selected"
                    : ""
                }
              >
                ${escapar(
                  vinculo.servidor?.usuario?.nome ??
                  `Servidor #${vinculo.servidorId}`
                )}
                — ${
                  PAPEL_ROTULO[vinculo.papel] ??
                  vinculo.papel
                }
              </option>
            `
          )
          .join("")
      : `
        <option value="">
          Nenhum servidor ativo elegível
        </option>
      `;

  select.disabled =
    !candidatos.length;

  setTexto(
    "textoTransferirTitularidade",
    `Transferir a titularidade de ${
      titularAtual.servidor
        ?.usuario?.nome ??
      "titular atual"
    } para outro servidor de ${
      nucleo.sigla ?? nucleo.nome ?? ""
    }.`
  );

  const erro =
    document.getElementById(
      "erroTransferirTitularidade"
    );

  if (erro) {
    erro.textContent = "";
  }

  document
    .getElementById(
      "modalTransferirTitularidade"
    )
    ?.showModal();
}

async function transferirTitularidade(
  evento
) {
  evento.preventDefault();

  const nucleo =
    estado.nucleoSelecionadoEquipe;

  if (
    !nucleo ||
    eu?.nivel !== "admin"
  ) {
    return;
  }

  const novoTitularServidorId =
    Number(
      document.getElementById(
        "novoTitularServidorId"
      )?.value
    );

  const erro =
    document.getElementById(
      "erroTransferirTitularidade"
    );

  if (!novoTitularServidorId) {
    if (erro) {
      erro.textContent =
        "Selecione o novo titular.";
    }
    return;
  }

  const submit =
    evento.submitter;

  if (submit) {
    submit.disabled = true;
  }

  try {
    await api.patch(
      `/nucleos/${nucleo.id}/titular`,
      {
        novoTitularServidorId,
      }
    );

    document
      .getElementById(
        "modalTransferirTitularidade"
      )
      ?.close();

    await recarregarDadosMantendoEquipe(
      nucleo.id
    );

    mostrarMensagemEquipe(
      "Titularidade transferida com sucesso.",
      "sucesso"
    );
  } catch (falha) {
    if (erro) {
      erro.textContent =
        falha?.message ||
        "Não foi possível transferir a titularidade.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
    }
  }
}

async function recarregarDadosMantendoEquipe(
  nucleoId
) {
  const [servidores, nucleos] =
    await Promise.all([
      api.get("/servidores"),
      api.get("/nucleos"),
    ]);

  estado.servidores =
    servidores;

  estado.nucleos =
    nucleos;

  estado.nucleoSelecionadoEquipe =
    estado.nucleos.find(
      (nucleo) =>
        nucleo.id === nucleoId
    ) ?? null;

  renderizarTudo();
  renderizarEquipeGerenciamento();
}

function mostrarMensagemEquipe(
  texto,
  tipo
) {
  const el =
    document.getElementById(
      "mensagemEquipe"
    );

  if (!el) {
    return;
  }

  el.hidden = false;
  el.textContent = texto;
  el.className =
    `mensagem-gerenciamento ${tipo}`;
}

function limparMensagemEquipe() {
  const el =
    document.getElementById(
      "mensagemEquipe"
    );

  if (!el) {
    return;
  }

  el.hidden = true;
  el.textContent = "";
  el.className =
    "mensagem-gerenciamento";
}

function servidoresFiltrados() {
  const busca =
    String(filtroBusca?.value ?? "")
      .trim()
      .toLocaleLowerCase("pt-BR");

  const nucleoId =
    Number(filtroNucleo?.value);

  const situacao =
    filtroSituacao?.value ?? "";

  const disponibilidade =
    filtroDisponibilidade?.value ?? "";

  return estado.servidores.filter(
    (servidor) => {
      const vinculos =
        servidor.nucleos ?? [];

      const textoBusca = [
        servidor.usuario?.nome,
        servidor.usuario?.email,
        servidor.cargo,
        servidor.matricula,
        ...vinculos.map(
          (vinculo) => vinculo.nucleo?.sigla
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");

      const passaBusca =
        !busca ||
        textoBusca.includes(busca);

      const passaNucleo =
        !nucleoId ||
        vinculos.some(
          (vinculo) =>
            vinculo.nucleoId === nucleoId ||
            vinculo.nucleo?.id === nucleoId
        );

      const passaSituacao =
        !situacao ||
        (situacao === "ativo"
          ? servidor.ativo
          : !servidor.ativo);

      const passaDisponibilidade =
        !disponibilidade ||
        servidor.disponibilidade ===
          disponibilidade;

      return (
        passaBusca &&
        passaNucleo &&
        passaSituacao &&
        passaDisponibilidade
      );
    }
  );
}

function renderizarLista() {
  if (!listaServidores) {
    return;
  }

  const servidores =
    servidoresFiltrados();

  listaServidores.innerHTML = "";

  if (estadoVazio) {
    estadoVazio.hidden =
      servidores.length > 0;
  }

  for (const servidor of servidores) {
    const linha =
      document.createElement("tr");

    linha.className =
      "linha-ticket";

    const nome =
      servidor.usuario?.nome ?? "—";

    const email =
      servidor.usuario?.email ?? "—";

    const cargo =
      servidor.cargo ?? "—";

    const disp =
      servidor.disponibilidade ??
      "ausente";

    const situacao =
      servidor.ativo
        ? `<span class="badge badge-verde">Ativo</span>`
        : `<span class="badge badge-cinza">Inativo</span>`;

    const rotuloAcao =
      podeAdministrar(servidor)
        ? "Gerenciar"
        : "Detalhes";

    linha.innerHTML = `
      <td class="col-id">#${servidor.id}</td>

      <td>
        <div class="servidor-identidade">
          <div class="servidor-avatar">
            ${iniciais(nome)}
          </div>

          <div class="servidor-identidade-texto">
            <strong>${escapar(nome)}</strong>
            <span>${escapar(email)}</span>
          </div>
        </div>
      </td>

      <td class="servidor-cargo">
        ${escapar(cargo)}
      </td>

      <td>
        <div class="vinculos-resumo">
          ${renderizarVinculosResumo(
            servidor.nucleos ?? []
          )}
        </div>
      </td>

      <td>
        <span class="badge ${
          DISP_CLASSE[disp] ??
          "badge-cinza"
        }">
          ${
            DISP_ROTULO[disp] ??
            escapar(disp)
          }
        </span>
      </td>

      <td>${situacao}</td>

      <td class="acoes-servidor">
        <button
          type="button"
          class="btn-gerenciar-servidor"
          data-servidor-id="${servidor.id}"
        >
          ${rotuloAcao}
          <i class="bi bi-chevron-right"></i>
        </button>
      </td>
    `;

    linha
      .querySelector(".btn-gerenciar-servidor")
      ?.addEventListener(
        "click",
        () => abrirGerenciamento(servidor.id)
      );

    listaServidores.appendChild(linha);
  }
}

function renderizarVinculosResumo(vinculos) {
  if (!vinculos.length) {
    return `
      <span class="vinculo-chip">
        Sem núcleo
      </span>
    `;
  }

  const principais =
    vinculos
      .slice(0, 3)
      .map((vinculo) => {
        const sigla =
          vinculo.nucleo?.sigla ??
          "Núcleo";

        const papel =
          PAPEL_ROTULO[vinculo.papel] ?? "";

        return `
          <span
            class="vinculo-chip"
            title="${escapar(papel)}"
          >
            <strong>${escapar(sigla)}</strong>
            ${
              papel
                ? `· ${escapar(papel)}`
                : ""
            }
          </span>
        `;
      })
      .join("");

  const restante =
    vinculos.length > 3
      ? `
        <span class="vinculo-chip">
          +${vinculos.length - 3}
        </span>
      `
      : "";

  return principais + restante;
}

function abrirGerenciamento(servidorId) {
  const servidor =
    estado.servidores.find(
      (item) => item.id === servidorId
    );

  if (!servidor) {
    return;
  }

  estado.selecionado =
    servidor;

  const admin =
    eu?.nivel === "admin";

  const proprio =
    estado.meuPerfil?.id ===
    servidor.id;

  const podeEditarPerfil =
    admin;

  const podeEditarDisponibilidade =
    admin || proprio;

  setTexto(
    "tituloGerenciarServidor",
    servidor.usuario?.nome ?? "Servidor"
  );

  setTexto(
    "emailGerenciarServidor",
    servidor.usuario?.email ?? ""
  );

  setValor(
    "gerenciarNome",
    servidor.usuario?.nome ?? ""
  );

  setValor(
    "gerenciarCargo",
    servidor.cargo ?? ""
  );

  setValor(
    "gerenciarMatricula",
    servidor.matricula ?? ""
  );

  setValor(
    "gerenciarDisponibilidade",
    servidor.disponibilidade ?? "ausente"
  );

  const campoCargo =
    document.getElementById("gerenciarCargo");

  const campoMatricula =
    document.getElementById("gerenciarMatricula");

  const campoDisponibilidade =
    document.getElementById(
      "gerenciarDisponibilidade"
    );

  if (campoCargo) {
    campoCargo.disabled =
      !podeEditarPerfil;
  }

  if (campoMatricula) {
    campoMatricula.disabled =
      !podeEditarPerfil;
  }

  if (campoDisponibilidade) {
    campoDisponibilidade.disabled =
      !podeEditarDisponibilidade ||
      !servidor.ativo;
  }

  const badge =
    document.getElementById(
      "badgeSituacaoGerenciar"
    );

  if (badge) {
    badge.textContent =
      servidor.ativo ? "Ativo" : "Inativo";

    badge.className =
      `badge ${
        servidor.ativo
          ? "badge-verde"
          : "badge-cinza"
      }`;
  }

  renderizarVinculosGerenciamento(
    servidor.nucleos ?? []
  );

  const secaoAdministrativa =
    document.getElementById(
      "secaoAdministrativa"
    );

  if (secaoAdministrativa) {
    secaoAdministrativa.hidden =
      !admin;
  }

  const btnAlternar =
    document.getElementById(
      "btnAlternarAtivo"
    );

  if (btnAlternar) {
    btnAlternar.textContent =
      servidor.ativo
        ? "Desativar servidor"
        : "Reativar servidor";
  }

  const btnSalvar =
    document.getElementById(
      "btnSalvarServidor"
    );

  if (btnSalvar) {
    btnSalvar.hidden =
      !(
        podeEditarPerfil ||
        podeEditarDisponibilidade
      );
  }

  limparMensagemGerenciamento();

  carregarAfastamentosServidor(
    servidor.id
  );

  painelGerenciar?.show();
}

async function carregarAfastamentosServidor(
  servidorId
) {
  const secao =
    document.getElementById(
      "secaoAfastamentos"
    );

  const estadoEl =
    document.getElementById(
      "estadoAfastamentos"
    );

  const lista =
    document.getElementById(
      "listaAfastamentos"
    );

  const btnNovo =
    document.getElementById(
      "btnNovoAfastamento"
    );

  if (
    !secao ||
    !estadoEl ||
    !lista
  ) {
    return;
  }

  secao.hidden = false;
  estadoEl.hidden = false;
  estadoEl.textContent =
    "Carregando afastamentos…";
  lista.innerHTML = "";

  estado.afastamentos = [];
  estado.afastamentoEditando =
    null;
  estado.podeGerenciarAfastamentos =
    false;

  if (btnNovo) {
    btnNovo.hidden = true;
  }

  try {
    const afastamentos =
      await api.get(
        `/afastamentos/servidor/${servidorId}`
      );

    /*
     * A mesma política vale para consulta e escrita:
     * - admin;
     * - próprio servidor ativo;
     * - chefia ativa de uma equipe à qual o alvo pertence.
     *
     * Se o GET respondeu 200, o backend já confirmou
     * que este usuário pode gerenciar os afastamentos do alvo.
     */
    estado.podeGerenciarAfastamentos =
      true;

    estado.afastamentos =
      afastamentos;

    if (btnNovo) {
      btnNovo.hidden =
        !estado.podeGerenciarAfastamentos ||
        !estado.selecionado?.ativo;
    }

    renderizarAfastamentos();
  } catch {
    /*
     * Para quem não tem autorização, nem mostramos
     * a seção com dados administrativos de afastamento.
     */
    secao.hidden = true;
  }
}

function renderizarAfastamentos() {
  const lista =
    document.getElementById(
      "listaAfastamentos"
    );

  const estadoEl =
    document.getElementById(
      "estadoAfastamentos"
    );

  if (!lista || !estadoEl) {
    return;
  }

  lista.innerHTML = "";

  if (
    estado.afastamentos.length ===
    0
  ) {
    estadoEl.hidden = false;
    estadoEl.textContent =
      "Nenhum afastamento cadastrado.";
    return;
  }

  estadoEl.hidden = true;

  for (
    const afastamento of
    estado.afastamentos
  ) {
    const item =
      document.createElement("div");

    item.className =
      "afastamento-item";

    const situacao =
      situacaoAfastamento(
        afastamento
      );

    item.innerHTML = `
      <div class="afastamento-info">
        <div class="afastamento-topo">
          <strong>
            ${escapar(
              afastamento.tipo ||
              "Afastamento"
            )}
          </strong>

          <span class="badge ${situacao.classe}">
            ${situacao.rotulo}
          </span>
        </div>

        <div class="afastamento-periodo">
          ${escapar(
            formatarDataHora(
              afastamento.inicio
            )
          )}
          →
          ${escapar(
            formatarDataHora(
              afastamento.fim
            )
          )}
        </div>
      </div>

      ${
        estado.podeGerenciarAfastamentos
          ? `
            <div class="afastamento-acoes">
              <button
                type="button"
                class="btn-afastamento"
                title="Editar afastamento"
                data-editar-afastamento="${afastamento.id}"
              >
                <i class="bi bi-pencil"></i>
              </button>

              <button
                type="button"
                class="btn-afastamento perigo"
                title="Excluir afastamento"
                data-excluir-afastamento="${afastamento.id}"
              >
                <i class="bi bi-trash"></i>
              </button>
            </div>
          `
          : ""
      }
    `;

    item
      .querySelector(
        `[data-editar-afastamento="${afastamento.id}"]`
      )
      ?.addEventListener(
        "click",
        () =>
          abrirEdicaoAfastamento(
            afastamento.id
          )
      );

    item
      .querySelector(
        `[data-excluir-afastamento="${afastamento.id}"]`
      )
      ?.addEventListener(
        "click",
        () =>
          excluirAfastamento(
            afastamento.id
          )
      );

    lista.appendChild(item);
  }
}

function situacaoAfastamento(
  afastamento
) {
  const agora =
    Date.now();

  const inicio =
    new Date(
      afastamento.inicio
    ).getTime();

  const fim =
    new Date(
      afastamento.fim
    ).getTime();

  if (agora < inicio) {
    return {
      rotulo: "Programado",
      classe: "badge-azul",
    };
  }

  if (
    agora >= inicio &&
    agora <= fim
  ) {
    return {
      rotulo: "Em andamento",
      classe: "badge-ambar",
    };
  }

  return {
    rotulo: "Encerrado",
    classe: "badge-cinza",
  };
}

function abrirNovoAfastamento() {
  if (
    !estado.selecionado ||
    !estado.podeGerenciarAfastamentos ||
    !estado.selecionado.ativo
  ) {
    return;
  }

  estado.afastamentoEditando =
    null;

  setTexto(
    "tituloModalAfastamento",
    "Registrar afastamento"
  );

  setTexto(
    "textoModalAfastamento",
    `Registrar período de ausência de ${
      estado.selecionado.usuario?.nome ??
      "servidor"
    }.`
  );

  setValor(
    "afastamentoTipo",
    ""
  );

  setValor(
    "afastamentoInicio",
    ""
  );

  setValor(
    "afastamentoFim",
    ""
  );

  limparErroAfastamento();

  document
    .getElementById(
      "modalAfastamento"
    )
    ?.showModal();
}

function abrirEdicaoAfastamento(
  id
) {
  const afastamento =
    estado.afastamentos.find(
      (item) =>
        item.id === id
    );

  if (
    !afastamento ||
    !estado.podeGerenciarAfastamentos
  ) {
    return;
  }

  estado.afastamentoEditando =
    afastamento;

  setTexto(
    "tituloModalAfastamento",
    "Editar afastamento"
  );

  setTexto(
    "textoModalAfastamento",
    "Atualize o tipo ou o período formal de ausência."
  );

  setValor(
    "afastamentoTipo",
    afastamento.tipo ?? ""
  );

  setValor(
    "afastamentoInicio",
    paraDatetimeLocal(
      afastamento.inicio
    )
  );

  setValor(
    "afastamentoFim",
    paraDatetimeLocal(
      afastamento.fim
    )
  );

  limparErroAfastamento();

  document
    .getElementById(
      "modalAfastamento"
    )
    ?.showModal();
}

async function salvarAfastamento(
  evento
) {
  evento.preventDefault();

  const servidor =
    estado.selecionado;

  if (
    !servidor ||
    !estado.podeGerenciarAfastamentos
  ) {
    return;
  }

  const inicioValor =
    document.getElementById(
      "afastamentoInicio"
    )?.value;

  const fimValor =
    document.getElementById(
      "afastamentoFim"
    )?.value;

  const tipo =
    document.getElementById(
      "afastamentoTipo"
    )?.value?.trim();

  const erro =
    document.getElementById(
      "erroFormAfastamento"
    );

  if (
    !inicioValor ||
    !fimValor
  ) {
    if (erro) {
      erro.textContent =
        "Informe início e fim do afastamento.";
    }
    return;
  }

  const inicio =
    new Date(inicioValor);

  const fim =
    new Date(fimValor);

  if (
    Number.isNaN(
      inicio.getTime()
    ) ||
    Number.isNaN(
      fim.getTime()
    ) ||
    fim <= inicio
  ) {
    if (erro) {
      erro.textContent =
        "O fim precisa ser posterior ao início.";
    }
    return;
  }

  const corpo = {
    inicio:
      inicio.toISOString(),
    fim:
      fim.toISOString(),
    tipo:
      tipo || undefined,
  };

  const submit =
    evento.submitter;

  if (submit) {
    submit.disabled = true;
  }

  limparErroAfastamento();

  try {
    const editando =
      !!estado.afastamentoEditando;

    if (editando) {
      await api.put(
        `/afastamentos/${estado.afastamentoEditando.id}`,
        corpo
      );
    } else {
      await api.post(
        `/afastamentos/servidor/${servidor.id}`,
        corpo
      );
    }

    document
      .getElementById(
        "modalAfastamento"
      )
      ?.close();

    const agora =
      Date.now();

    if (
      inicio.getTime() <= agora &&
      fim.getTime() >= agora
    ) {
      /*
       * O backend já persistiu "ausente" na mesma transaction.
       * Aqui apenas refletimos imediatamente na tela, sem F5.
       */
      servidor.disponibilidade =
        "ausente";

      setValor(
        "gerenciarDisponibilidade",
        "ausente"
      );

      renderizarTudo();
    }

    await carregarAfastamentosServidor(
      servidor.id
    );

    mostrarMensagemGerenciamento(
      editando
        ? "Afastamento atualizado."
        : "Afastamento registrado.",
      "sucesso"
    );
  } catch (falha) {
    if (erro) {
      erro.textContent =
        falha?.message ||
        "Não foi possível salvar o afastamento.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
    }
  }
}

async function excluirAfastamento(
  id
) {
  const servidor =
    estado.selecionado;

  const afastamento =
    estado.afastamentos.find(
      (item) =>
        item.id === id
    );

  if (
    !servidor ||
    !afastamento ||
    !estado.podeGerenciarAfastamentos
  ) {
    return;
  }

  const tipo =
    afastamento.tipo ||
    "este afastamento";

  if (
    !confirm(
      `Excluir ${tipo}?`
    )
  ) {
    return;
  }

  try {
    await api.del(
      `/afastamentos/${id}`
    );

    await carregarAfastamentosServidor(
      servidor.id
    );

    mostrarMensagemGerenciamento(
      "Afastamento excluído.",
      "sucesso"
    );
  } catch (erro) {
    mostrarMensagemGerenciamento(
      erro?.message ||
        "Não foi possível excluir o afastamento.",
      "erro"
    );
  }
}

function formatarDataHora(
  valor
) {
  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime()
    )
  ) {
    return "Data inválida";
  }

  return new Intl.DateTimeFormat(
    "pt-BR",
    {
      dateStyle: "short",
      timeStyle: "short",
    }
  ).format(data);
}

function paraDatetimeLocal(
  valor
) {
  const data =
    new Date(valor);

  if (
    Number.isNaN(
      data.getTime()
    )
  ) {
    return "";
  }

  const pad =
    (numero) =>
      String(numero)
        .padStart(2, "0");

  return [
    data.getFullYear(),
    "-",
    pad(
      data.getMonth() + 1
    ),
    "-",
    pad(
      data.getDate()
    ),
    "T",
    pad(
      data.getHours()
    ),
    ":",
    pad(
      data.getMinutes()
    ),
  ].join("");
}

function limparErroAfastamento() {
  const erro =
    document.getElementById(
      "erroFormAfastamento"
    );

  if (erro) {
    erro.textContent = "";
  }
}

function renderizarVinculosGerenciamento(vinculos) {
  const cont =
    document.getElementById(
      "listaVinculosServidor"
    );

  if (!cont) {
    return;
  }

  if (!vinculos.length) {
    cont.innerHTML = `
      <div class="lista-vinculos-vazia">
        Este servidor ainda não está vinculado a nenhum núcleo.
      </div>
    `;
    return;
  }

  cont.innerHTML =
    vinculos
      .map((vinculo) => {
        const nucleo =
          vinculo.nucleo ?? {};

        const papel =
          PAPEL_ROTULO[vinculo.papel] ??
          vinculo.papel ??
          "Atendente";

        return `
          <div class="vinculo-linha">
            <div>
              <strong>${escapar(
                nucleo.sigla ??
                  nucleo.nome ??
                  "Núcleo"
              )}</strong>
              <span>${escapar(
                nucleo.nome ?? ""
              )}</span>
            </div>

            <span class="papel papel-${
              vinculo.papel ??
              "atendente"
            }">
              ${escapar(papel)}
            </span>
          </div>
        `;
      })
      .join("");
}

async function salvarServidorSelecionado() {
  const servidor =
    estado.selecionado;

  if (!servidor) {
    return;
  }

  const admin =
    eu?.nivel === "admin";

  const proprio =
    estado.meuPerfil?.id ===
    servidor.id;

  const podeEditarDisponibilidade =
    admin || proprio;

  const btn =
    document.getElementById(
      "btnSalvarServidor"
    );

  if (btn) {
    btn.disabled = true;
  }

  limparMensagemGerenciamento();

  try {
    if (admin) {
      await api.put(
        `/servidores/${servidor.id}`,
        {
          cargo:
            document.getElementById(
              "gerenciarCargo"
            )?.value?.trim(),

          matricula:
            document.getElementById(
              "gerenciarMatricula"
            )?.value?.trim() ||
            undefined,
        }
      );
    }

    if (
      podeEditarDisponibilidade &&
      servidor.ativo
    ) {
      const disponibilidade =
        document.getElementById(
          "gerenciarDisponibilidade"
        )?.value;

      if (
        disponibilidade &&
        disponibilidade !==
          servidor.disponibilidade
      ) {
        await api.patch(
          `/servidores/${servidor.id}/disponibilidade`,
          { disponibilidade }
        );
      }
    }

    await recarregarServidores();

    mostrarMensagemGerenciamento(
      "Alterações salvas com sucesso.",
      "sucesso"
    );
  } catch (erro) {
    mostrarMensagemGerenciamento(
      erro?.message ||
        "Não foi possível salvar as alterações.",
      "erro"
    );
  } finally {
    if (btn) {
      btn.disabled = false;
    }
  }
}

async function alternarSituacaoServidor() {
  const servidor =
    estado.selecionado;

  if (
    !servidor ||
    eu?.nivel !== "admin"
  ) {
    return;
  }

  const pergunta =
    servidor.ativo
      ? `Desativar ${
          servidor.usuario?.nome ??
          "este servidor"
        }?`
      : `Reativar ${
          servidor.usuario?.nome ??
          "este servidor"
        }?`;

  if (!confirm(pergunta)) {
    return;
  }

  const btn =
    document.getElementById(
      "btnAlternarAtivo"
    );

  if (btn) {
    btn.disabled = true;
  }

  limparMensagemGerenciamento();

  try {
    if (servidor.ativo) {
      await api.del(
        `/servidores/${servidor.id}`
      );
    } else {
      await api.patch(
        `/servidores/${servidor.id}/reativar`
      );
    }

    await recarregarServidores();

    const atualizado =
      estado.servidores.find(
        (item) => item.id === servidor.id
      );

    if (atualizado) {
      abrirGerenciamento(atualizado.id);
    }

    mostrarMensagemGerenciamento(
      servidor.ativo
        ? "Servidor desativado."
        : "Servidor reativado. Ele permanece ausente até alterar a disponibilidade.",
      "sucesso"
    );
  } catch (erro) {
    mostrarMensagemGerenciamento(
      erro?.message ||
        "Não foi possível alterar a situação do servidor.",
      "erro"
    );
  } finally {
    if (btn) {
      btn.disabled = false;
    }
  }
}

function abrirCadastroServidor() {
  const modal =
    document.getElementById(
      "modalNovoServidor"
    );

  const erro =
    document.getElementById(
      "erroNovoServidor"
    );

  document
    .getElementById("formNovoServidor")
    ?.reset();

  if (erro) {
    erro.textContent = "";
  }

  modal?.showModal();
}

async function criarNovoServidor(evento) {
  evento.preventDefault();

  if (eu?.nivel !== "admin") {
    return;
  }

  const erro =
    document.getElementById(
      "erroNovoServidor"
    );

  const submit =
    evento.submitter;

  if (submit) {
    submit.disabled = true;
  }

  if (erro) {
    erro.textContent = "";
  }

  try {
    await api.post(
      "/servidores",
      {
        nome:
          document.getElementById(
            "novoNome"
          ).value.trim(),

        email:
          document.getElementById(
            "novoEmail"
          ).value.trim(),

        senha:
          document.getElementById(
            "novoSenha"
          ).value,

        cargo:
          document.getElementById(
            "novoCargo"
          ).value.trim(),

        matricula:
          document.getElementById(
            "novoMatricula"
          ).value.trim() ||
          undefined,

        afiliacao:
          document.getElementById(
            "novoAfiliacao"
          ).value.trim() ||
          undefined,
      }
    );

    document
      .getElementById("modalNovoServidor")
      ?.close();

    await recarregarServidores();
  } catch (falha) {
    if (erro) {
      erro.textContent =
        falha?.message ||
        "Não foi possível criar o servidor.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
    }
  }
}

async function recarregarServidores() {
  const [servidores, nucleos] =
    await Promise.all([
      api.get("/servidores"),
      api.get("/nucleos"),
    ]);

  estado.servidores = servidores;
  estado.nucleos = nucleos;

  renderizarTudo();
}

function podeAdministrar(servidor) {
  if (eu?.nivel === "admin") {
    return true;
  }

  return (
    estado.meuPerfil?.id ===
    servidor.id
  );
}

function mostrarMensagemGerenciamento(
  texto,
  tipo
) {
  const el =
    document.getElementById(
      "mensagemGerenciamento"
    );

  if (!el) {
    return;
  }

  el.hidden = false;
  el.textContent = texto;
  el.className =
    `mensagem-gerenciamento ${tipo}`;
}

function limparMensagemGerenciamento() {
  const el =
    document.getElementById(
      "mensagemGerenciamento"
    );

  if (!el) {
    return;
  }

  el.hidden = true;
  el.textContent = "";
  el.className =
    "mensagem-gerenciamento";
}

function setTexto(id, valor) {
  const el =
    document.getElementById(id);

  if (el) {
    el.textContent = valor ?? "";
  }
}

function setValor(id, valor) {
  const el =
    document.getElementById(id);

  if (el) {
    el.value = valor ?? "";
  }
}

function iniciais(nome) {
  const partes =
    String(nome ?? "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);

  if (!partes.length) {
    return "—";
  }

  const primeira =
    partes[0][0] ?? "";

  const ultima =
    partes.length > 1
      ? partes[partes.length - 1][0] ?? ""
      : "";

  return (
    primeira + ultima
  ).toUpperCase();
}

function escapar(texto) {
  const div =
    document.createElement("div");

  div.textContent =
    texto ?? "";

  return div.innerHTML;
}
