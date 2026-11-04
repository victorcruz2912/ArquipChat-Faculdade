// ==============================================================
// auth.js — guarda de rota e identidade no cliente.
//
// HOJE: baseia-se no token do localStorage (a checagem é no cliente).
// META 9 (cookie httpOnly): a guarda migra para um middleware no
//        SERVIDOR (Express decide antes de renderizar a página); este
//        arquivo passaria a só ler o /me e fazer logout.
// ==============================================================

const CHAVE_TOKEN = "token";
const CHAVE_USUARIO = "usuario";

// decodifica o payload do JWT (base64) — apenas leitura, não valida a assinatura
function lerToken(jwt) {
  try {
    const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload));
  } catch {
    return null;
  }
}

// dados do usuário logado (do token): { sub, nivel } — ou null
function usuarioAtual() {
  const token = localStorage.getItem(CHAVE_TOKEN);
  return token ? lerToken(token) : null;
}

// perfil guardado no login (nome etc.) — ou null
function perfilSalvo() {
  try {
    const perfil = JSON.parse(localStorage.getItem(CHAVE_USUARIO) || "null");
    return perfil && typeof perfil === "object" && !Array.isArray(perfil)
      ? perfil
      : null;
  } catch {
    // Dado local inválido ou armazenamento indisponível: não quebrar o header.
    return null;
  }
}

// PROTEGE a página: sem token, volta ao login.
// Chame no topo do JS de páginas privadas: if (!protegerPagina()) return;
function protegerPagina() {
  if (!localStorage.getItem(CHAVE_TOKEN)) {
    window.location.href = window.arquipUrl("/login");
    return false;
  }
  return true;
}

// PROTEGE por papel: só os níveis informados entram.
// Ex.: no painel do servidor → exigirNivel("servidor", "admin")
function exigirNivel(...niveisPermitidos) {
  if (!protegerPagina()) return false;
  const usuario = usuarioAtual();
  if (!usuario || !niveisPermitidos.includes(usuario.nivel)) {
    window.location.href = window.arquipUrl("/"); // sem permissão → raiz da aplicação
    return false;
  }
  return true;
}

// encerra a sessão (com JWT, "sair" é descartar o token no cliente)
function sair() {
  localStorage.removeItem(CHAVE_TOKEN);
  localStorage.removeItem(CHAVE_USUARIO);
  window.location.href = window.arquipUrl("/login");
}