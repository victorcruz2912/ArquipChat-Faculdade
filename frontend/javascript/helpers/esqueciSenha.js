document.addEventListener("DOMContentLoaded", () => {
  const temaSalvo = localStorage.getItem("theme");
  if (temaSalvo) {
    document.documentElement.setAttribute("data-bs-theme", temaSalvo);
  }

  // Configura o evento de clique no botão de alternância
  const botaoTema = document.querySelector(".btn-alternar-tema");
  if (botaoTema) {
    botaoTema.addEventListener("click", () => {
      const htmlAtual = document.documentElement;
      const temaAtual = htmlAtual.getAttribute("data-bs-theme");
      const novoTema = temaAtual === "dark" ? "light" : "dark";

      htmlAtual.setAttribute("data-bs-theme", novoTema);
      localStorage.setItem("theme", novoTema);
    });
  }
});