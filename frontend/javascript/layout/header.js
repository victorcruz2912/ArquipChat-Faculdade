// Header: iniciais do avatar, menu do usuário e busca global.
(function () {
  const btnAvatar = document.getElementById("btnAvatar");
  const dropdown = document.getElementById("dropdownUsuario");
  const menu = document.getElementById("menuUsuario");
  const btnSairHeader = document.getElementById("btnSairHeader");
  const formBusca = document.getElementById("buscaGlobal");
  const campoBusca = document.getElementById("campoBuscaGlobal");

  // Nome apenas para exibição; o JWT atual contém sub e nivel, não nome.
  const perfil = (typeof perfilSalvo === "function") ? perfilSalvo() : null;
  const nome = (typeof perfil?.nome === "string") ? perfil.nome.trim() : "";
  if (btnAvatar) {
    const partes = nome ? nome.split(/\s+/) : [];
    const iniciais = partes.length
      ? partes[0].charAt(0) + (partes.length > 1 ? partes.at(-1).charAt(0) : "")
      : "?";

    btnAvatar.textContent = iniciais.toLocaleUpperCase("pt-BR");
    btnAvatar.setAttribute(
      "aria-label",
      nome ? `Abrir menu de ${nome}` : "Abrir menu do usuário"
    );
  }

  // Menu do usuário (abre/fecha)
  function fechar() {
    if (!dropdown) return;
    dropdown.hidden = true;
    btnAvatar?.setAttribute("aria-expanded", "false");
  }
  if (btnAvatar && dropdown) {
    btnAvatar.addEventListener("click", (e) => {
      e.stopPropagation();
      const aberto = !dropdown.hidden;
      dropdown.hidden = aberto;
      btnAvatar.setAttribute("aria-expanded", String(!aberto));
    });
  }
  document.addEventListener("click", (e) => { if (menu && !menu.contains(e.target)) fechar(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fechar(); });

  if (btnSairHeader) btnSairHeader.addEventListener("click", () => { if (typeof sair === "function") sair(); });

  // Busca global → leva pra home já filtrada
  if (campoBusca) {
    campoBusca.addEventListener("input", () => {
      if (typeof window.buscarNaHome === "function") window.buscarNaHome(campoBusca.value);
    });
  }
  if (formBusca) {
    formBusca.addEventListener("submit", (e) => {
      e.preventDefault();
      if (typeof window.buscarNaHome === "function") {
        window.buscarNaHome(campoBusca.value);           // já na home → filtra
      } else {
        const termo = campoBusca.value.trim();           // outra página → vai pra home
        window.location.href =
          window.arquipUrl("/homeUsuario") +
          (termo ? "?busca=" + encodeURIComponent(termo) : "");
      }
    });
  }
})
();