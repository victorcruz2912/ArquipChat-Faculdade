document.addEventListener('DOMContentLoaded', () => {
  // 1. Aplica o tema salvo assim que a página carrega (padrão é 'light')
  const temaSalvo = localStorage.getItem('theme') || 'light';
  document.documentElement.setAttribute('data-bs-theme', temaSalvo);
  atualizarLogo(temaSalvo);

  // 2. Função principal para alternar e salvar o tema
  function alternarTema() {
    const htmlAtual = document.documentElement.getAttribute('data-bs-theme');
    const novoTema = htmlAtual === 'dark' ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-bs-theme', novoTema);
    localStorage.setItem('theme', novoTema);
    atualizarLogo(novoTema);
  }

  // 3. Função auxiliar que troca a imagem da logo em qualquer página
  function atualizarLogo(tema) {
    const logoImg = document.getElementById('logoBrasao');
    if (!logoImg) return; // Se a página não tiver a logo, não quebra o código

    if (tema === 'dark') {
      logoImg.src = window.arquipUrl("/recursos/imagens/logos/brasao-sp-branco.png");
    } else {
      logoImg.src = window.arquipUrl("/recursos/imagens/logos/brasao-sp.png");
    }
  }

  // 4. Vincula o evento ao botão do header (se ele existir na página atual)
  const botaoTema = document.getElementById('btnAlternarTema');
  if (botaoTema) {
    botaoTema.addEventListener('click', alternarTema);
  }
});
