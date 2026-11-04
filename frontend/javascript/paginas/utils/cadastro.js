// Inicialização de Tema (Dark Mode / Light Mode)

document.addEventListener("DOMContentLoaded", () => {
  // 1. Restaura o tema salvo no localStorage
  const temaSalvo = localStorage.getItem("theme");
  if (temaSalvo) {
    document.documentElement.setAttribute("data-bs-theme", temaSalvo);
  }

  // 2. Configura o botão flutuante de alternância de tema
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

  
  // Elementos da tela
  
  const formulario = document.getElementById("formCadastro");
  if (!formulario) return; 

  const campoNome = document.getElementById("nome");
  const campoEmail = document.getElementById("email");
  const campoSenha = document.getElementById("senha");
  const campoConfirmarSenha = document.getElementById("confirmar-senha");

  const statusNome = document.getElementById("statusNome");
  const statusEmail = document.getElementById("statusEmail");
  const statusSenha = document.getElementById("statusSenha");
  const statusTermos = document.getElementById("statusTermos");

  const botoesOlho = document.querySelectorAll(".btn-olho");
  const checkboxTermos = document.getElementById("termos");
  const radioMunicipe = document.getElementById("municipe");
  const radioServidor = document.getElementById("servidor");


  // Eventos
  
  botoesOlho.forEach((botao) =>
    botao.addEventListener("click", alternarVisibilidadeSenha)
  );

  if (radioMunicipe) radioMunicipe.addEventListener("change", alterarPerfil);
  if (radioServidor) radioServidor.addEventListener("change", alterarPerfil);

  formulario.addEventListener("submit", validarCadastro);

  // Carrega a lista de órgãos ao abrir a página
  carregarAfiliacoes();
});

// Mostrar / ocultar senha

function alternarVisibilidadeSenha(evento) {
  const botao = evento.currentTarget;
  const input = botao.parentElement.querySelector("input");
  const icone = botao.querySelector("i");

  if (!input || !icone) return;

  if (input.type === "password") {
    input.type = "text";
    icone.classList.remove("bi-eye");
    icone.classList.add("bi-eye-slash");
  } else {
    input.type = "password";
    icone.classList.remove("bi-eye-slash");
    icone.classList.add("bi-eye");
  }
}

// Alternar perfil (mostra o órgão para "servidor público"; esconde a senha dele)

function alterarPerfil() {
  const radioServidor = document.getElementById("servidor");
  if (!radioServidor) return;

  const ehServidor = radioServidor.checked;

  const grupoOrgao = document.getElementById("grupoOrgao");
  if (grupoOrgao) grupoOrgao.style.display = ehServidor ? "block" : "none";

  // Esconde a senha para servidor (fluxo de senha de rede — futuro)
  const camposSenha = document.getElementById("campos-senha");
  if (camposSenha) camposSenha.classList.toggle("oculto", ehServidor);
}


// Carregar afiliações (JSON) e montar o <select> agrupado

async function carregarAfiliacoes() {
  const select = document.getElementById("orgao");
  if (!select) return;

  try {
    const resp = await fetch(window.arquipUrl("/recursos/utils/json/afiliacoes.json"));
    const dados = await resp.json();

    const grupoSec = document.createElement("optgroup");
    grupoSec.label = "Secretarias";
    dados.secretarias.forEach(({ sigla, nome }) => {
      grupoSec.appendChild(new Option(`${sigla} - ${nome}`, sigla));
    });

    const grupoOrg = document.createElement("optgroup");
    grupoOrg.label = "Órgãos Externos";
    dados.orgaos.forEach(({ sigla, nome }) => {
      grupoOrg.appendChild(new Option(`${sigla} - ${nome}`, sigla));
    });

    select.appendChild(grupoSec);
    select.appendChild(grupoOrg);
  } catch (err) {
    console.error("Falha ao carregar afiliações:", err);
  }
}


// Validar e cadastrar

async function validarCadastro(evento) {
  evento.preventDefault();

  const campoNome = document.getElementById("nome");
  const campoEmail = document.getElementById("email");
  const checkboxTermos = document.getElementById("termos");
  const radioServidor = document.getElementById("servidor");

  const statusNome = document.getElementById("statusNome");
  const statusEmail = document.getElementById("statusEmail");
  const statusSenha = document.getElementById("statusSenha");
  const statusTermos = document.getElementById("statusTermos");

  // Limpa mensagens anteriores
  if (statusNome) statusNome.textContent = "";
  if (statusEmail) statusEmail.textContent = "";
  if (statusSenha) statusSenha.textContent = "";
  if (statusTermos) statusTermos.textContent = "";

  // ---- Validações comuns aos dois perfis: nome e e-mail ----
  if (campoNome.value.trim() === "") {
    return mostrarErro(statusNome, "Informe seu nome completo.", campoNome);
  }

  const email = campoEmail.value.trim();
  if (email === "") {
    return mostrarErro(statusEmail, "Informe seu e-mail.", campoEmail);
  }
  const formatoEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!formatoEmail.test(email)) {
    return mostrarErro(statusEmail, "Informe um e-mail válido.", campoEmail);
  }

  // Termos (comum aos dois)
  if (!checkboxTermos.checked) {
    return mostrarErro(statusTermos, "Você precisa aceitar os termos para continuar.");
  }

  // ---- A partir daqui, o caminho DIVERGE por perfil ----
  if (radioServidor && radioServidor.checked) {
    cadastrarServidor(email);
  } else {
    cadastrarMunicipe(email);
  }
}


// Caminho MUNÍCIPE: valida senha e cadastra de verdade (POST /auth/cadastro)

async function cadastrarMunicipe(email) {
  const campoSenha = document.getElementById("senha");
  const campoConfirmarSenha = document.getElementById("confirmar-senha");
  const campoNome = document.getElementById("nome");
  const statusSenha = document.getElementById("statusSenha");
  const statusEmail = document.getElementById("statusEmail");

  const senha = campoSenha.value;

  if (senha.length < 8) {
    return mostrarErro(statusSenha, "A senha deve conter no mínimo 8 caracteres.", campoSenha);
  }
  if (!/[A-Z]/.test(senha)) {
    return mostrarErro(statusSenha, "A senha deve conter pelo menos uma letra maiúscula.", campoSenha);
  }
  if (!/[0-9]/.test(senha)) {
    return mostrarErro(statusSenha, "A senha deve conter pelo menos um número.", campoSenha);
  }
  if (!/[!@#$%^&*(),.?":{}|<>_\-\\[\]\/+=~`';]/.test(senha)) {
    return mostrarErro(statusSenha, "A senha deve conter pelo menos um caractere especial.", campoSenha);
  }
  if (senha !== campoConfirmarSenha.value) {
    return mostrarErro(statusSenha, "As senhas não coincidem.", campoConfirmarSenha);
  }

  const corpo = {
    nome: campoNome.value.trim(),
    email,
    senha,
    afiliacao: null, // Munícipe não tem órgão
  };

  try {
    const resposta = await fetch(window.arquipUrl("/api/auth/cadastro"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });

    const dados = await resposta.json();

    if (resposta.ok) {
      // 201: guarda o token (auto-login)
      localStorage.setItem("token", dados.token);
      localStorage.setItem("usuario", JSON.stringify(dados.usuario));
      window.location.href = window.arquipUrl("/homeUsuario");
      return;
    }

    if (resposta.status === 400 && dados.detalhes) {
      mostrarErro(statusEmail, dados.detalhes?.[0]?.mensagem || "Dados inválidos.");
    } else {
      mostrarErro(statusEmail, dados.erro || "Não foi possível cadastrar.");
    }
  } catch (err) {
    mostrarErro(statusEmail, "Erro de conexão com o servidor.");
  }
}


// Caminho SERVIDOR PÚBLICO: placeholder até o fluxo de senha de rede (AD/PRODAM) existir

function cadastrarServidor(email) {
  const statusEmail = document.getElementById("statusEmail");
  const campoOrgao = document.getElementById("orgao");
  const afiliacao = campoOrgao ? campoOrgao.value.trim() : "";

  if (!afiliacao) {
    return mostrarErro(statusEmail, "Selecione o seu órgão de origem.", campoOrgao);
  }

  // TODO: quando o provisionamento por rede (AD/PRODAM) existir, chamar o backend aqui.
  alert(
    "Cadastro de servidor público: o acesso será provisionado pela rede da Prefeitura. " +
    "Você receberá as instruções no e-mail institucional."
  );
}


// Utilitário de erro

function mostrarErro(elemento, mensagem, campoFoco) {
  if (!elemento) return;
  elemento.textContent = mensagem;
  elemento.style.color = "#dc3545";
  if (campoFoco) campoFoco.focus();
}