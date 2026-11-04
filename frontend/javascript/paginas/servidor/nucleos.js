// nucleos.js — visão estrutural + administração dos núcleos.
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
  nucleos: [],
  servidores: [],
  nucleoSelecionado: null,
  modoFormNucleo: "criar",

  permissoes: {
    ehAdmin: false,
    servidorId: null,
    podeAdministrarEstrutura: false,
    nucleosEmQueExerceChefia: [],
    podeTransferirTitularidade: false,
  },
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

const listaNucleos =
  document.getElementById("listaNucleos");

const estadoCarregando =
  document.getElementById("estadoCarregando");

const estadoVazio =
  document.getElementById("estadoVazioNucleos");

const filtroBusca =
  document.getElementById("filtroBuscaNucleo");

const filtroSituacao =
  document.getElementById("filtroSituacaoNucleo");

const filtroEstrutura =
  document.getElementById("filtroEstruturaNucleo");

const btnNovoNucleo =
  document.getElementById("btnNovoNucleo");

const painelNucleoEl =
  document.getElementById("painelNucleo");

const painelNucleo =
  painelNucleoEl && window.bootstrap
    ? new bootstrap.Offcanvas(painelNucleoEl)
    : null;

const painelEquipeEl =
  document.getElementById("painelEquipeNucleo");

const painelEquipe =
  painelEquipeEl && window.bootstrap
    ? new bootstrap.Offcanvas(painelEquipeEl)
    : null;

iniciar();

async function iniciar() {
  registrarEventos();

  try {
    await recarregarDados();
    focarNucleoDaUrl();

    if (estadoCarregando) {
      estadoCarregando.hidden = true;
    }
  } catch (erro) {
    if (estadoCarregando) {
      estadoCarregando.textContent =
        erro?.message ||
        "Não foi possível carregar os núcleos.";
    }
  }
}

function registrarEventos() {
  filtroBusca?.addEventListener(
    "input",
    renderizarNucleos
  );

  filtroSituacao?.addEventListener(
    "change",
    renderizarNucleos
  );

  filtroEstrutura?.addEventListener(
    "change",
    renderizarNucleos
  );

  btnNovoNucleo?.addEventListener(
    "click",
    abrirCadastroNucleo
  );

  document
    .getElementById("btnEditarNucleo")
    ?.addEventListener(
      "click",
      abrirEdicaoNucleo
    );

  document
    .getElementById("btnAbrirEquipeNucleo")
    ?.addEventListener(
      "click",
      () => {
        if (estado.nucleoSelecionado) {
          abrirEquipe(
            estado.nucleoSelecionado.id
          );
        }
      }
    );

  document
    .getElementById("btnAlternarSituacaoNucleo")
    ?.addEventListener(
      "click",
      alternarSituacaoNucleo
    );

  const modalNucleo =
    document.getElementById("modalNucleo");

  document
    .getElementById("btnFecharModalNucleo")
    ?.addEventListener(
      "click",
      () => modalNucleo?.close()
    );

  document
    .getElementById("btnCancelarModalNucleo")
    ?.addEventListener(
      "click",
      () => modalNucleo?.close()
    );

  document
    .getElementById("formNucleo")
    ?.addEventListener(
      "submit",
      salvarNucleo
    );

  document
    .getElementById("btnVincularServidor")
    ?.addEventListener(
      "click",
      abrirModalVinculo
    );

  const modalVinculo =
    document.getElementById("modalVincularServidor");

  document
    .getElementById("btnFecharModalVinculo")
    ?.addEventListener(
      "click",
      () => modalVinculo?.close()
    );

  document
    .getElementById("btnCancelarModalVinculo")
    ?.addEventListener(
      "click",
      () => modalVinculo?.close()
    );

  document
    .getElementById("formVincularServidor")
    ?.addEventListener(
      "submit",
      vincularServidor
    );

  const modalTransferencia =
    document.getElementById("modalTransferirTitularidade");

  document
    .getElementById("btnFecharModalTransferencia")
    ?.addEventListener(
      "click",
      () => modalTransferencia?.close()
    );

  document
    .getElementById("btnCancelarModalTransferencia")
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

async function recarregarDados() {
  const [
    nucleos,
    servidores,
    permissoes,
  ] =
    await Promise.all([
      api.get("/nucleos"),
      api.get("/servidores"),
      api.get("/nucleos/permissoes"),
    ]);

  estado.nucleos = nucleos;
  estado.servidores = servidores;
  estado.permissoes = permissoes;

  if (btnNovoNucleo) {
    btnNovoNucleo.hidden =
      !podeAdministrarEstrutura();
  }

  if (estado.nucleoSelecionado) {
    estado.nucleoSelecionado =
      estado.nucleos.find(
        (nucleo) =>
          nucleo.id ===
          estado.nucleoSelecionado.id
      ) ?? null;
  }

  renderizarResumo();
  renderizarNucleos();
}

function renderizarResumo() {
  const cont =
    document.getElementById("resumoGerenciar");

  if (!cont) {
    return;
  }

  const ativos =
    estado.nucleos.filter(
      (nucleo) => nucleo.ativo
    ).length;

  const semTitular =
    estado.nucleos.filter(
      (nucleo) =>
        nucleo.ativo &&
        !obterVinculoPorPapel(
          nucleo,
          "titular"
        )
    ).length;

  const idsServidores =
    new Set();

  for (const nucleo of estado.nucleos) {
    for (const vinculo of nucleo.servidores ?? []) {
      idsServidores.add(
        vinculo.servidorId
      );
    }
  }

  const cards = [
    {
      rotulo: "Núcleos",
      valor: estado.nucleos.length,
      cor: "azul",
      icone: "bi-diagram-3",
    },
    {
      rotulo: "Ativos",
      valor: ativos,
      cor: "verde",
      icone: "bi-check-circle",
    },
    {
      rotulo: "Sem titular",
      valor: semTitular,
      cor: semTitular > 0 ? "ambar" : "verde",
      icone: "bi-person-exclamation",
    },
    {
      rotulo: "Servidores vinculados",
      valor: idsServidores.size,
      cor: "cinza",
      icone: "bi-person-badge",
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

function nucleosFiltrados() {
  const busca =
    String(filtroBusca?.value ?? "")
      .trim()
      .toLocaleLowerCase("pt-BR");

  const situacao =
    filtroSituacao?.value ?? "";

  const estrutura =
    filtroEstrutura?.value ?? "";

  return estado.nucleos.filter(
    (nucleo) => {
      const equipe =
        nucleo.servidores ?? [];

      const texto = [
        nucleo.sigla,
        nucleo.nome,
        nucleo.email,
        nucleo.descricao,
        ...equipe.map(
          (vinculo) =>
            vinculo.servidor
              ?.usuario?.nome
        ),
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("pt-BR");

      const passaBusca =
        !busca ||
        texto.includes(busca);

      const passaSituacao =
        !situacao ||
        (
          situacao === "ativo"
            ? nucleo.ativo
            : !nucleo.ativo
        );

      const temTitular =
        !!obterVinculoPorPapel(
          nucleo,
          "titular"
        );

      const temSuplente =
        !!obterVinculoPorPapel(
          nucleo,
          "suplente"
        );

      let passaEstrutura = true;

      if (estrutura === "sem_titular") {
        passaEstrutura =
          !temTitular;
      }

      if (estrutura === "sem_suplente") {
        passaEstrutura =
          !temSuplente;
      }

      if (estrutura === "sem_equipe") {
        passaEstrutura =
          equipe.length === 0;
      }

      return (
        passaBusca &&
        passaSituacao &&
        passaEstrutura
      );
    }
  );
}

function renderizarNucleos() {
  if (!listaNucleos) {
    return;
  }

  const nucleos =
    nucleosFiltrados();

  listaNucleos.innerHTML = "";

  if (estadoVazio) {
    estadoVazio.hidden =
      nucleos.length > 0;
  }

  for (const nucleo of nucleos) {
    const equipe =
      nucleo.servidores ?? [];

    const titular =
      obterVinculoPorPapel(
        nucleo,
        "titular"
      );

    const suplente =
      obterVinculoPorPapel(
        nucleo,
        "suplente"
      );

    const atendentes =
      equipe.filter(
        (vinculo) =>
          vinculo.papel === "atendente"
      ).length;

    const disponiveis =
      equipe.filter(
        (vinculo) =>
          vinculo.servidor?.ativo &&
          vinculo.servidor
            ?.disponibilidade ===
            "disponivel"
      ).length;

    const card =
      document.createElement("article");

    card.id =
      `nucleo-${nucleo.id}`;

    card.className =
      `nucleo-card ${
        nucleo.ativo ? "" : "inativo"
      } ${
        nucleo.ativo && !titular
          ? "nucleo-sem-titular"
          : ""
      }`;

    card.innerHTML = `
      <div class="nucleo-card-conteudo">
        <div class="nucleo-cabecalho">
          <div class="nucleo-titulo">
            <strong>
              ${escapar(nucleo.sigla ?? "")}
            </strong>
            <span>
              ${escapar(nucleo.nome ?? "")}
            </span>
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

        <p class="nucleo-descricao">
          ${escapar(
            nucleo.descricao ||
            "Sem descrição cadastrada."
          )}
        </p>

        <div class="nucleo-estrutura">
          <div class="nucleo-estrutura-item">
            <span>Titular</span>
            <strong title="${escapar(
              nomeServidor(titular)
            )}">
              ${escapar(nomeServidor(titular))}
            </strong>
          </div>

          <div class="nucleo-estrutura-item">
            <span>Suplente</span>
            <strong title="${escapar(
              nomeServidor(suplente)
            )}">
              ${escapar(nomeServidor(suplente))}
            </strong>
          </div>

          <div class="nucleo-estrutura-item">
            <span>Atendentes</span>
            <strong>${atendentes}</strong>
          </div>

          <div class="nucleo-estrutura-item">
            <span>Disponíveis</span>
            <strong>${disponiveis} de ${equipe.length}</strong>
          </div>
        </div>

        ${
          nucleo.ativo && !titular
            ? `
              <div class="nucleo-alerta">
                <i class="bi bi-exclamation-triangle"></i>
                Núcleo sem titular — regularize a chefia.
              </div>
            `
            : ""
        }
      </div>

      <div class="nucleo-card-acoes">
        <button
          type="button"
          class="nucleo-card-acao"
          data-detalhes
        >
          <i class="bi bi-info-circle"></i>
          Detalhes
        </button>

        <button
          type="button"
          class="nucleo-card-acao primaria"
          data-equipe
        >
          <i class="bi bi-people"></i>
          ${
            podeGerenciarEquipe(nucleo.id)
              ? "Gerenciar equipe"
              : "Ver equipe"
          }
        </button>
      </div>
    `;

    card
      .querySelector("[data-detalhes]")
      ?.addEventListener(
        "click",
        () =>
          abrirDetalhesNucleo(
            nucleo.id
          )
      );

    card
      .querySelector("[data-equipe]")
      ?.addEventListener(
        "click",
        () =>
          abrirEquipe(
            nucleo.id
          )
      );

    listaNucleos.appendChild(card);
  }
}

function abrirDetalhesNucleo(nucleoId) {
  const nucleo =
    obterNucleo(nucleoId);

  if (!nucleo) {
    return;
  }

  estado.nucleoSelecionado =
    nucleo;

  setTexto(
    "siglaPainelNucleo",
    nucleo.sigla ?? "Núcleo"
  );

  setTexto(
    "tituloPainelNucleo",
    nucleo.nome ?? "Núcleo"
  );

  setTexto(
    "emailPainelNucleo",
    nucleo.email ?? ""
  );

  setTexto(
    "detalheSiglaNucleo",
    nucleo.sigla ?? "—"
  );

  setTexto(
    "detalheEmailNucleo",
    nucleo.email ?? "—"
  );

  setTexto(
    "detalheDescricaoNucleo",
    nucleo.descricao ||
      "Sem descrição cadastrada."
  );

  const badge =
    document.getElementById(
      "badgeSituacaoNucleo"
    );

  if (badge) {
    badge.textContent =
      nucleo.ativo
        ? "Ativo"
        : "Inativo";

    badge.className =
      `badge ${
        nucleo.ativo
          ? "badge-verde"
          : "badge-cinza"
      }`;
  }

  renderizarEstruturaResumo(
    nucleo
  );

  const administraEstrutura =
    podeAdministrarEstrutura();

  const btnEditar =
    document.getElementById(
      "btnEditarNucleo"
    );

  if (btnEditar) {
    btnEditar.hidden =
      !administraEstrutura;
  }

  const secaoSituacao =
    document.getElementById(
      "secaoSituacaoNucleo"
    );

  if (secaoSituacao) {
    secaoSituacao.hidden =
      !administraEstrutura;
  }

  const btnSituacao =
    document.getElementById(
      "btnAlternarSituacaoNucleo"
    );

  if (btnSituacao) {
    btnSituacao.textContent =
      nucleo.ativo
        ? "Desativar núcleo"
        : "Reativar núcleo";
  }

  setTexto(
    "textoSituacaoNucleo",
    nucleo.ativo
      ? "A desativação só é permitida quando não houver servidores vinculados nem tickets ativos."
      : "Reative o núcleo para permitir novas alterações estruturais."
  );

  setTexto(
    "rotuloAbrirEquipe",
    podeGerenciarEquipe(nucleo.id)
      ? "Gerenciar equipe"
      : "Ver equipe"
  );

  const link =
    document.getElementById(
      "linkServidoresNucleo"
    );

  if (link) {
    link.href =
      window.arquipUrl(`/servidores?nucleo=${nucleo.id}`);
  }

  limparMensagemNucleo();
  painelNucleo?.show();
}

function renderizarEstruturaResumo(
  nucleo
) {
  const cont =
    document.getElementById(
      "estruturaResumoNucleo"
    );

  if (!cont) {
    return;
  }

  const equipe =
    nucleo.servidores ?? [];

  const titular =
    obterVinculoPorPapel(
      nucleo,
      "titular"
    );

  const suplente =
    obterVinculoPorPapel(
      nucleo,
      "suplente"
    );

  cont.innerHTML = `
    <div class="estrutura-resumo-item">
      <span>Titular</span>
      <strong>${escapar(
        nomeServidor(titular)
      )}</strong>
    </div>

    <div class="estrutura-resumo-item">
      <span>Suplente</span>
      <strong>${escapar(
        nomeServidor(suplente)
      )}</strong>
    </div>

    <div class="estrutura-resumo-item">
      <span>Equipe</span>
      <strong>
        ${equipe.length}
        ${
          equipe.length === 1
            ? "servidor"
            : "servidores"
        }
      </strong>
    </div>

    <div class="estrutura-resumo-item">
      <span>Disponíveis</span>
      <strong>
        ${
          equipe.filter(
            (vinculo) =>
              vinculo.servidor?.ativo &&
              vinculo.servidor
                ?.disponibilidade ===
                "disponivel"
          ).length
        }
      </strong>
    </div>
  `;
}

function abrirCadastroNucleo() {
  if (!podeAdministrarEstrutura()) {
    return;
  }

  estado.modoFormNucleo =
    "criar";

  estado.nucleoSelecionado =
    null;

  setTexto(
    "eyebrowModalNucleo",
    "Cadastro"
  );

  setTexto(
    "tituloModalNucleo",
    "Novo núcleo"
  );

  setTexto(
    "textoModalNucleo",
    "Cadastre um novo setor do Arquivo."
  );

  setValor("nucleoSigla", "");
  setValor("nucleoEmail", "");
  setValor("nucleoNome", "");
  setValor("nucleoDescricao", "");

  limparErro("erroFormNucleo");

  document
    .getElementById("modalNucleo")
    ?.showModal();
}

function abrirEdicaoNucleo() {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeAdministrarEstrutura()
  ) {
    return;
  }

  estado.modoFormNucleo =
    "editar";

  setTexto(
    "eyebrowModalNucleo",
    "Edição"
  );

  setTexto(
    "tituloModalNucleo",
    "Editar núcleo"
  );

  setTexto(
    "textoModalNucleo",
    "Atualize as informações institucionais do setor."
  );

  setValor(
    "nucleoSigla",
    nucleo.sigla ?? ""
  );

  setValor(
    "nucleoEmail",
    nucleo.email ?? ""
  );

  setValor(
    "nucleoNome",
    nucleo.nome ?? ""
  );

  setValor(
    "nucleoDescricao",
    nucleo.descricao ?? ""
  );

  limparErro("erroFormNucleo");

  document
    .getElementById("modalNucleo")
    ?.showModal();
}

async function salvarNucleo(evento) {
  evento.preventDefault();

  if (!podeAdministrarEstrutura()) {
    return;
  }

  const corpo = {
    nome:
      document.getElementById(
        "nucleoNome"
      ).value.trim(),

    sigla:
      document.getElementById(
        "nucleoSigla"
      ).value.trim(),

    email:
      document.getElementById(
        "nucleoEmail"
      ).value.trim(),

    descricao:
      document.getElementById(
        "nucleoDescricao"
      ).value.trim() ||
      undefined,
  };

  const erro =
    document.getElementById(
      "erroFormNucleo"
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
    let salvo;

    if (
      estado.modoFormNucleo ===
      "criar"
    ) {
      salvo =
        await api.post(
          "/nucleos",
          corpo
        );
    } else {
      salvo =
        await api.put(
          `/nucleos/${estado.nucleoSelecionado.id}`,
          corpo
        );
    }

    document
      .getElementById("modalNucleo")
      ?.close();

    await recarregarDados();

    const atualizado =
      obterNucleo(salvo.id);

    if (
      estado.modoFormNucleo ===
      "criar" &&
      atualizado
    ) {
      /*
       * Núcleo recém-criado nasce sem vínculos.
       * Leva direto à regularização da chefia.
       */
      abrirEquipe(
        atualizado.id
      );

      mostrarMensagemEquipe(
        "Núcleo criado. Vincule a equipe e defina o titular.",
        "sucesso"
      );
    } else if (atualizado) {
      abrirDetalhesNucleo(
        atualizado.id
      );

      mostrarMensagemNucleo(
        "Informações atualizadas.",
        "sucesso"
      );
    }
  } catch (falha) {
    if (erro) {
      erro.textContent =
        falha?.message ||
        "Não foi possível salvar o núcleo.";
    }
  } finally {
    if (submit) {
      submit.disabled = false;
    }
  }
}

async function alternarSituacaoNucleo() {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeAdministrarEstrutura()
  ) {
    return;
  }

  const pergunta =
    nucleo.ativo
      ? `Desativar o núcleo ${nucleo.sigla}?`
      : `Reativar o núcleo ${nucleo.sigla}?`;

  if (!confirm(pergunta)) {
    return;
  }

  const btn =
    document.getElementById(
      "btnAlternarSituacaoNucleo"
    );

  if (btn) {
    btn.disabled = true;
  }

  limparMensagemNucleo();

  try {
    if (nucleo.ativo) {
      await api.del(
        `/nucleos/${nucleo.id}`
      );
    } else {
      await api.patch(
        `/nucleos/${nucleo.id}/reativar`
      );
    }

    const id =
      nucleo.id;

    await recarregarDados();

    abrirDetalhesNucleo(id);

    mostrarMensagemNucleo(
      nucleo.ativo
        ? "Núcleo desativado."
        : "Núcleo reativado.",
      "sucesso"
    );
  } catch (erro) {
    mostrarMensagemNucleo(
      erro?.message ||
        "Não foi possível alterar a situação do núcleo.",
      "erro"
    );
  } finally {
    if (btn) {
      btn.disabled = false;
    }
  }
}

/* ============================================================
   Equipe
   ============================================================ */

function abrirEquipe(nucleoId) {
  const nucleo =
    obterNucleo(nucleoId);

  if (!nucleo) {
    return;
  }

  estado.nucleoSelecionado =
    nucleo;

  setTexto(
    "siglaEquipeNucleo",
    nucleo.sigla ?? "Núcleo"
  );

  setTexto(
    "tituloEquipeNucleo",
    nucleo.nome ?? "Equipe"
  );

  setTexto(
    "descricaoEquipeNucleo",
    nucleo.ativo
      ? "Composição atual da equipe."
      : "Núcleo inativo — alterações estruturais estão bloqueadas."
  );

  setTexto(
    "textoModoEquipe",
    podeGerenciarEquipe(nucleo.id)
      ? "Gerencie os vínculos e papéis dos servidores."
      : "Modo consulta: visualize a composição da equipe."
  );

  const btnVincular =
    document.getElementById(
      "btnVincularServidor"
    );

  if (btnVincular) {
    btnVincular.hidden =
      !podeGerenciarEquipe(nucleo.id) ||
      !nucleo.ativo;
  }

  limparMensagemEquipe();
  renderizarEquipe();
  painelEquipe?.show();
}

function renderizarEquipe() {
  const cont =
    document.getElementById(
      "listaEquipe"
    );

  const nucleo =
    estado.nucleoSelecionado;

  if (!cont || !nucleo) {
    return;
  }

  const ordem = {
    titular: 0,
    suplente: 1,
    atendente: 2,
  };

  const equipe =
    (nucleo.servidores ?? [])
      .slice()
      .sort(
        (a, b) => {
          const papel =
            (ordem[a.papel] ?? 9) -
            (ordem[b.papel] ?? 9);

          if (papel !== 0) {
            return papel;
          }

          return nomeServidor(a)
            .localeCompare(
              nomeServidor(b),
              "pt-BR"
            );
        }
      );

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
      nomeServidor(vinculo);

    const detalhe = [
      servidor.cargo,
      servidor.ativo === false
        ? "Inativo"
        : DISP_ROTULO[
            servidor.disponibilidade
          ],
    ]
      .filter(Boolean)
      .join(" · ");

    const gerenciaEquipe =
      podeGerenciarEquipe(nucleo.id);

    const podeEditar =
      gerenciaEquipe &&
      nucleo.ativo &&
      servidor.ativo !== false;

    const membro =
      document.createElement("div");

    membro.className =
      `equipe-membro ${
        servidor.ativo === false
          ? "inativo"
          : ""
      }`;

    const controlePapel =
      vinculo.papel === "titular"
        ? `
          <div class="equipe-papel-fixo">
            <span>Papel</span>
            <span class="papel papel-titular">
              Titular
            </span>
          </div>
        `
        : gerenciaEquipe
          ? `
            <div class="equipe-papel-controle">
              <label>
                Papel
              </label>
              <select
                data-papel="${servidor.id}"
                ${podeEditar ? "" : "disabled"}
              >
                ${opcoesPapel(vinculo.papel)}
              </select>
            </div>
          `
          : `
            <div class="equipe-papel-fixo">
              <span>Papel</span>
              <span class="papel papel-${vinculo.papel}">
                ${escapar(
                  PAPEL_ROTULO[vinculo.papel] ??
                  vinculo.papel
                )}
              </span>
            </div>
          `;

    const acoes =
      gerenciaEquipe
        ? `
          <div class="equipe-acoes">
            ${
              vinculo.papel === "titular"
                ? (
                    podeTransferirTitularidade()
                      ? `
                        <button
                          type="button"
                          class="btn-acao-equipe"
                          data-transferir
                          ${nucleo.ativo ? "" : "disabled"}
                        >
                          <i class="bi bi-arrow-left-right"></i>
                          Transferir
                        </button>
                      `
                      : ""
                  )
                : `
                  <button
                    type="button"
                    class="btn-acao-equipe perigo"
                    data-remover="${servidor.id}"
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
      <div class="equipe-identidade">
        <div class="equipe-avatar">
          ${iniciais(nome)}
        </div>

        <div class="equipe-identidade-texto">
          <strong>${escapar(nome)}</strong>
          <span>${escapar(detalhe || "Servidor")}</span>
        </div>
      </div>

      ${controlePapel}
      ${acoes}
    `;

    membro
      .querySelector(
        `[data-papel="${servidor.id}"]`
      )
      ?.addEventListener(
        "change",
        (evento) =>
          alterarPapel(
            servidor.id,
            vinculo.papel,
            evento.currentTarget.value
          )
      );

    membro
      .querySelector(
        `[data-remover="${servidor.id}"]`
      )
      ?.addEventListener(
        "click",
        () =>
          removerServidor(
            servidor.id
          )
      );

    membro
      .querySelector("[data-transferir]")
      ?.addEventListener(
        "click",
        () =>
          abrirModalTransferencia()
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

async function alterarPapel(
  servidorId,
  papelAnterior,
  novoPapel
) {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeGerenciarEquipe(nucleo.id) ||
    novoPapel === papelAnterior
  ) {
    return;
  }

  const titularAtual =
    obterVinculoPorPapel(
      nucleo,
      "titular"
    );

  /*
   * Promover alguém quando já existe titular
   * significa transferência de titularidade.
   */
  if (
    novoPapel === "titular" &&
    titularAtual &&
    titularAtual.servidorId !==
      servidorId
  ) {
    if (
      !podeTransferirTitularidade()
    ) {
      renderizarEquipe();

      mostrarMensagemEquipe(
        "A troca formal de titularidade continua restrita ao administrador.",
        "erro"
      );
      return;
    }

    abrirModalTransferencia(
      servidorId
    );

    renderizarEquipe();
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

    await recarregarMantendoNucleo(
      nucleo.id
    );

    mostrarMensagemEquipe(
      "Papel atualizado com sucesso.",
      "sucesso"
    );
  } catch (erro) {
    renderizarEquipe();

    mostrarMensagemEquipe(
      erro?.message ||
        "Não foi possível alterar o papel.",
      "erro"
    );
  }
}

function abrirModalVinculo() {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeGerenciarEquipe(nucleo.id) ||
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

  const temTitular =
    !!obterVinculoPorPapel(
      nucleo,
      "titular"
    );

  const papel =
    document.getElementById(
      "vincularPapel"
    );

  const opcaoTitular =
    papel?.querySelector(
      'option[value="titular"]'
    );

  if (opcaoTitular) {
    opcaoTitular.disabled =
      temTitular;
  }

  /*
   * Núcleo novo sem titular:
   * facilita o fluxo sugerindo Titular primeiro.
   */
  if (papel) {
    papel.value =
      temTitular
        ? "atendente"
        : "titular";
  }

  setTexto(
    "ajudaVincularPapel",
    temTitular
      ? "A titularidade já está ocupada. Use a transferência para trocar a chefia."
      : "Este núcleo ainda não possui titular. Recomendamos definir a chefia primeiro."
  );

  setTexto(
    "textoModalVinculo",
    `Adicionar servidor a ${
      nucleo.sigla ?? nucleo.nome ?? "este núcleo"
    }.`
  );

  limparErro(
    "erroFormVinculo"
  );

  document
    .getElementById(
      "modalVincularServidor"
    )
    ?.showModal();
}

async function vincularServidor(
  evento
) {
  evento.preventDefault();

  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeGerenciarEquipe(nucleo.id)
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
      "erroFormVinculo"
    );

  if (!servidorId || !papel) {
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
        "modalVincularServidor"
      )
      ?.close();

    await recarregarMantendoNucleo(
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

async function removerServidor(
  servidorId
) {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeGerenciarEquipe(nucleo.id)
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
    nomeServidor(vinculo);

  if (
    !confirm(
      `Remover ${nome} da equipe de ${nucleo.sigla}?`
    )
  ) {
    return;
  }

  limparMensagemEquipe();

  try {
    await api.del(
      `/nucleos/${nucleo.id}/servidores/${servidorId}`
    );

    await recarregarMantendoNucleo(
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

function abrirModalTransferencia(
  candidatoId = null
) {
  const nucleo =
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeTransferirTitularidade() ||
    !nucleo.ativo
  ) {
    return;
  }

  const titular =
    obterVinculoPorPapel(
      nucleo,
      "titular"
    );

  if (!titular) {
    mostrarMensagemEquipe(
      "Este núcleo ainda não possui titular. Defina Titular diretamente no primeiro vínculo ou em um servidor já vinculado.",
      "erro"
    );
    return;
  }

  const candidatos =
    (nucleo.servidores ?? [])
      .filter(
        (vinculo) =>
          vinculo.servidorId !==
            titular.servidorId &&
          vinculo.servidor?.ativo
      )
      .sort(
        (a, b) =>
          nomeServidor(a)
            .localeCompare(
              nomeServidor(b),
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
                  nomeServidor(vinculo)
                )}
                — ${escapar(
                  PAPEL_ROTULO[vinculo.papel] ??
                  vinculo.papel
                )}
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
    "textoModalTransferencia",
    `Transferir a titularidade de ${nomeServidor(titular)} para outro servidor de ${nucleo.sigla}.`
  );

  limparErro(
    "erroFormTransferencia"
  );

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
    estado.nucleoSelecionado;

  if (
    !nucleo ||
    !podeTransferirTitularidade()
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
      "erroFormTransferencia"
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

    await recarregarMantendoNucleo(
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

async function recarregarMantendoNucleo(
  nucleoId
) {
  await recarregarDados();

  estado.nucleoSelecionado =
    obterNucleo(nucleoId);

  renderizarEquipe();
}

/* ============================================================
   Helpers
   ============================================================ */

function podeAdministrarEstrutura() {
  return !!estado.permissoes
    ?.podeAdministrarEstrutura;
}

function podeGerenciarEquipe(
  nucleoId
) {
  if (
    estado.permissoes?.ehAdmin
  ) {
    return true;
  }

  return (
    estado.permissoes
      ?.nucleosEmQueExerceChefia ??
    []
  ).includes(
    Number(nucleoId)
  );
}

function podeTransferirTitularidade() {
  return !!estado.permissoes
    ?.podeTransferirTitularidade;
}

function obterNucleo(id) {
  return estado.nucleos.find(
    (nucleo) =>
      nucleo.id === Number(id)
  );
}

function obterVinculoPorPapel(
  nucleo,
  papel
) {
  return (nucleo.servidores ?? [])
    .find(
      (vinculo) =>
        vinculo.papel === papel
    );
}

function nomeServidor(vinculo) {
  return vinculo?.servidor
    ?.usuario?.nome ??
    "Não definido";
}

function focarNucleoDaUrl() {
  const id =
    Number(
      new URLSearchParams(
        window.location.search
      ).get("nucleo")
    );

  if (!id) {
    return;
  }

  requestAnimationFrame(
    () => {
      const card =
        document.getElementById(
          `nucleo-${id}`
        );

      if (!card) {
        return;
      }

      card.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });

      card.classList.add(
        "destaque"
      );

      setTimeout(
        () =>
          card.classList.remove(
            "destaque"
          ),
        2400
      );
    }
  );
}

function mostrarMensagemNucleo(
  texto,
  tipo
) {
  mostrarMensagem(
    "mensagemNucleo",
    texto,
    tipo
  );
}

function limparMensagemNucleo() {
  limparMensagem(
    "mensagemNucleo"
  );
}

function mostrarMensagemEquipe(
  texto,
  tipo
) {
  mostrarMensagem(
    "mensagemEquipe",
    texto,
    tipo
  );
}

function limparMensagemEquipe() {
  limparMensagem(
    "mensagemEquipe"
  );
}

function mostrarMensagem(
  id,
  texto,
  tipo
) {
  const el =
    document.getElementById(id);

  if (!el) {
    return;
  }

  el.hidden = false;
  el.textContent = texto;
  el.className =
    `mensagem-gerenciamento ${tipo}`;
}

function limparMensagem(id) {
  const el =
    document.getElementById(id);

  if (!el) {
    return;
  }

  el.hidden = true;
  el.textContent = "";
  el.className =
    "mensagem-gerenciamento";
}

function limparErro(id) {
  const el =
    document.getElementById(id);

  if (el) {
    el.textContent = "";
  }
}

function setTexto(id, valor) {
  const el =
    document.getElementById(id);

  if (el) {
    el.textContent =
      valor ?? "";
  }
}

function setValor(id, valor) {
  const el =
    document.getElementById(id);

  if (el) {
    el.value =
      valor ?? "";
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
      ? partes[
          partes.length - 1
        ][0] ?? ""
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
