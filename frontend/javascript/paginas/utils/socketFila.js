/*
 * socketFila.js
 * ------------------------------------------------------------
 * Adaptador de eventos da fila/home.
 *
 * NÃO cria conexão Socket.IO.
 * Usa a conexão global criada por socketCliente.js.
 *
 * Também não renderiza DOM diretamente:
 * transforma eventos Socket em CustomEvents e cada home
 * atualiza seu próprio estado.
 */
(function () {
  const socket =
    window.ArquipSocket
      ?.obter?.();

  if (!socket) {
    console.warn(
      "SocketFila não iniciado: conexão global indisponível."
    );

    return;
  }

  socket.on(
    "ticket:criado",
    (ticket) =>
      publicar(
        "arquip:ticket-criado",
        ticket
      )
  );

  const eventosTicket = [
    "assumido",
    "respondido",
    "retomado",
    "pendente",
    "encerrado",
    "cancelado",
  ];

  for (
    const evento of
    eventosTicket
  ) {
    socket.on(
      `ticket:${evento}`,
      (ticket) =>
        publicar(
          `arquip:ticket-${evento}`,
          ticket
        )
    );
  }

  function publicar(
    nome,
    detalhe
  ) {
    document.dispatchEvent(
      new CustomEvent(
        nome,
        {
          detail:
            detalhe,
        }
      )
    );
  }
})();