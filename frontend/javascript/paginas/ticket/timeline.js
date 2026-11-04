// AC-042 — apresentação da linha do tempo sem requisições HTTP próprias.
// Recebe os mesmos dados que ticket.js já carregou para a conversa formal.
(function () {
  function eventosDoTicket(ticket, mensagens) {
    if (!ticket) return [];
    const eventos = [];
    if (ticket.criadoEm) {
      eventos.push({
        tipo: "criado", quando: ticket.criadoEm,
        texto: "Atendimento criado", icone: "bi-plus-circle"
      });
    }

    for (const mensagem of Array.isArray(mensagens) ? mensagens : []) {
      if (mensagem.canal === "tempo_real") continue;
      const autor = mensagem.tipoRemetente === "servidor" ? "Atendente"
        : mensagem.tipoRemetente === "sistema" ? "Sistema" : "Solicitante";
      eventos.push({
        tipo: "mensagem", quando: mensagem.criadoEm,
        texto: `${autor} enviou uma mensagem`, icone: "bi-chat-dots"
      });
    }

    if (ticket.encerradoEm) {
      eventos.push({
        tipo: "encerrado", quando: ticket.encerradoEm,
        texto: "Atendimento encerrado", icone: "bi-check-circle"
      });
    }

    return eventos.filter((e) => e.quando).sort((a, b) =>
      new Date(a.quando).getTime() - new Date(b.quando).getTime()
    );
  }

  function formatarData(iso) {
    const data = new Date(iso);
    return Number.isNaN(data.getTime()) ? "" : data.toLocaleString("pt-BR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function renderizar(ticket, mensagens) {
    const lista = document.getElementById("linhaTempo");
    const contador = document.getElementById("timelineContagem");
    if (!lista) return;

    const eventos = eventosDoTicket(ticket, mensagens);
    const fragmento = document.createDocumentFragment();
    for (const evento of eventos) {
      const item = document.createElement("li");
      item.className = `ticket-timeline-item ticket-timeline-${evento.tipo}`;
      const icone = document.createElement("i");
      icone.className = `bi ${evento.icone}`;
      icone.setAttribute("aria-hidden", "true");
      const corpo = document.createElement("span");
      corpo.className = "ticket-timeline-item-texto";
      corpo.textContent = evento.texto;
      const data = document.createElement("time");
      data.textContent = formatarData(evento.quando);
      data.dateTime = evento.quando;
      item.append(icone, corpo, data);
      fragmento.appendChild(item);
    }
    if (mensagens === null) {
      const item = document.createElement("li");
      item.className = "ticket-timeline-vazia";
      item.textContent = "Histórico de mensagens indisponível ou ainda carregando.";
      fragmento.appendChild(item);
    } else if (eventos.length === 0) {
      const item = document.createElement("li");
      item.className = "ticket-timeline-vazia";
      item.textContent = "Nenhum evento disponível neste atendimento.";
      fragmento.appendChild(item);
    }
    lista.replaceChildren(fragmento);
    if (contador) contador.textContent = String(eventos.length);
  }

  window.ArquipTimeline = Object.freeze({ renderizar, eventosDoTicket });
})();
