// Elementos da tela
const formulario = document.getElementById("formLogin");
const campoLogin = document.getElementById("login");
const mensagemErro = document.getElementById("statusLogin");
const campoSenha = document.getElementById("senha");
const botaoOlho = document.querySelector(".btn-olho");
const iconeOlho = botaoOlho ? botaoOlho.querySelector("i") : null;
const brasaoPrefeitura = document.getElementById("brasaoPrefeitura");

// Botões de acessibilidade do Header
const botoesAcessibilidade = document.querySelectorAll(".botao-acessibilidade");
const botaoAumentarFonte = botoesAcessibilidade[0];
const botaoDiminuirFonte = botoesAcessibilidade[1];
const botaoContraste = botoesAcessibilidade[botoesAcessibilidade.length - 1];

// Configuração de tamanho de fonte (Sempre inicia em 16px)
let tamanhoFonteAtual = 16;
const tamanhoMinimo = 12;
const tamanhoMaximo = 24;

// Função auxiliar para atualizar o brasão conforme o tema
function atualizarBrasao(tema) {
  if (!brasaoPrefeitura) return;
  if (tema === "dark") {
    brasaoPrefeitura.src = window.arquipUrl("/recursos/imagens/logos/brasao-sp-branco.png");
  } else {
    brasaoPrefeitura.src = window.arquipUrl("/recursos/imagens/logos/brasao-sp.png");
  }
}

// Inicialização
document.addEventListener("DOMContentLoaded", () => {
  const temaSalvo = localStorage.getItem("theme") || "light";
  document.documentElement.setAttribute("data-bs-theme", temaSalvo);
  atualizarBrasao(temaSalvo);

  // Garante que o tamanho da fonte sempre inicia no padrão ao carregar/atualizar
  tamanhoFonteAtual = 16;
  document.documentElement.style.fontSize = tamanhoFonteAtual + "px";
});

// Eventos
if (formulario) {
  formulario.addEventListener("submit", fazerLogin);
}

if (botaoOlho) {
  botaoOlho.addEventListener("click", alternarVisibilidadeSenha);
}

if (botaoContraste) {
  botaoContraste.addEventListener("click", alternarModoEscuro);
}

if (botaoAumentarFonte) {
  botaoAumentarFonte.addEventListener("click", () => alterarTamanhoFonte("aumentar"));
}

if (botaoDiminuirFonte) {
  botaoDiminuirFonte.addEventListener("click", () => alterarTamanhoFonte("diminuir"));
}

// Funções

// Função de envio do formulário de login (Exemplo de tratamento)
function fazerLogin(evento) {
  evento.preventDefault();

  const loginValor = campoLogin ? campoLogin.value.trim() : "";
  const senhaValor = campoSenha ? campoSenha.value.trim() : "";

  // Validação simples de exemplo
  if (loginValor === "" || senhaValor === "") {
    mostrarErro("Por favor, preencha todos os campos.");
    return;
  }

  // Simulação de requisição / sucesso
  esconderErro();
  // Aqui você pode adicionar a lógica de submissão do seu sistema (fetch, axios, submit nativo, etc.)
}

// Alterna entre o tema claro e o modo escuro refinado
function alternarModoEscuro() {
  const htmlAtual = document.documentElement;
  const temaAtual = htmlAtual.getAttribute("data-bs-theme");
  const novoTema = temaAtual === "dark" ? "light" : "dark";

  htmlAtual.setAttribute("data-bs-theme", novoTema);
  localStorage.setItem("theme", novoTema);
  atualizarBrasao(novoTema);
}

// Altera o tamanho da fonte apenas na sessão atual (sem salvar no localStorage)
function alterarTamanhoFonte(acao) {
  if (acao === "aumentar" && tamanhoFonteAtual < tamanhoMaximo) {
    tamanhoFonteAtual += 2;
  } else if (acao === "diminuir" && tamanhoFonteAtual > tamanhoMinimo) {
    tamanhoFonteAtual -= 2;
  }

  document.documentElement.style.fontSize = tamanhoFonteAtual + "px";
}

// decide a home conforme o papel do usuário (roteamento pós-login)
function destinoPorNivel(nivel) {
  return window.arquipUrl(
    (nivel === "servidor" || nivel === "admin")
      ? "/homeAtendente"
      : "/homeUsuario"
  );
}

async function fazerLogin(evento) {
  evento.preventDefault();
  if (!mensagemErro) return;
 
  mensagemErro.textContent = "";
  mensagemErro.style.color = "#dc3545";

  const corpo = {
    email: campoLogin.value.trim(),
    senha: campoSenha.value,
  };

  try {
    // caminho relativo: o Express serve front E API (mesma origem)
    const resposta = await fetch(window.arquipUrl("/api/auth/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });

    const dados = await resposta.json();

    if (resposta.ok) {
      localStorage.setItem("token", dados.token);
      localStorage.setItem("usuario", JSON.stringify(dados.usuario));
      window.location.href = destinoPorNivel(dados.usuario?.nivel);
      return;
    }

    if (resposta.status === 400 && dados.detalhes) {
      mensagemErro.textContent = dados.detalhes[0].mensagem;
    } else {
      mensagemErro.textContent = dados.erro || "Não foi possível entrar.";
    }
  } catch (err) {
    mensagemErro.textContent = "Erro de conexão com o servidor.";
  }
}

function alternarVisibilidadeSenha() {
  if (!campoSenha || !iconeOlho) return;
  const oculta = campoSenha.type === "password";
  campoSenha.type = oculta ? "text" : "password";
  iconeOlho.classList.toggle("bi-eye");
  iconeOlho.classList.toggle("bi-eye-slash");
}