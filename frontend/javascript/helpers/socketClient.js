/*
 * socketCliente.js
 * ------------------------------------------------------------
 * Conexão Socket.IO única por aba do ArquipChat.
 *
 * Responsabilidade:
 * - criar no máximo UMA conexão;
 * - reaproveitá-la entre fila, ticket, notificações etc.;
 * - não conhecer regras específicas de nenhuma feature.
 *
 * Uso:
 *   const socket = window.ArquipSocket?.obter();
 */
(function () {
  let socket = null;

  function obterToken() {
    return localStorage.getItem(
      "token"
    );
  }

  function criarSocket() {
    if (socket) {
      return socket;
    }

    const token =
      obterToken();

    if (
      !token ||
      typeof io !==
        "function"
    ) {
      return null;
    }

    socket =
      io({
        path: window.ARQUIP_CONFIG?.socketPath ?? "/socket.io",
        auth: {
          token,
        },
      });

    socket.on(
      "connect_error",
      (erro) => {
        console.warn(
          "Socket global não conectado:",
          erro?.message ??
          erro
        );
      }
    );

    return socket;
  }

  function obter() {
    return (
      socket ??
      criarSocket()
    );
  }

  function conectado() {
    return (
      socket?.connected ===
      true
    );
  }

  function desconectar() {
    if (!socket) {
      return;
    }

    socket.disconnect();
    socket = null;
  }

  window.ArquipSocket = {
    obter,
    conectado,
    desconectar,
  };

  /*
   * Inicializa cedo nas páginas autenticadas para que o servidor
   * já registre salas globais como usuario:/nucleo:/admins.
   *
   * Sem token, não cria conexão.
   */
  criarSocket();
})();