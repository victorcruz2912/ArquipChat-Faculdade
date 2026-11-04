(function () {
  const aside = document.querySelector(".sidebar-ticket");
  if (!aside) return;
  const ticketId = Number(new URLSearchParams(location.search).get("ticket"));
  if (!ticketId) return;
  const eu = (typeof usuarioAtual === "function") ? usuarioAtual() : null;

  // "Voltar" dinâmico por papel (cidadão → home; equipe → painel)
  const voltar = aside.querySelector(".voltar-ticket");
  if (voltar) {
    const ehEquipe = eu?.nivel === "servidor" || eu?.nivel === "admin";
    voltar.href = window.arquipUrl(
      ehEquipe ? "/homeAtendente" : "/homeUsuario"
    );
  }

  const stNumero = document.getElementById("stNumero");
  const stStatus = document.getElementById("stStatus");
  const acaoResponder = document.getElementById("acaoResponder");
  const acaoTempoReal = document.getElementById("acaoTempoReal");
  const acaoEncerrar = document.getElementById("acaoEncerrar");

  const ROTULO = { em_analise:"Em análise", aberto:"Aberto", em_atendimento:"Em atendimento", respondido:"Respondido", pendente:"Pendente", encerrado:"Encerrado" };
  const CLASSE = { em_analise:"badge-cinza", aberto:"badge-azul", em_atendimento:"badge-ambar", respondido:"badge-verde", pendente:"badge-ambar", encerrado:"badge-cinza" };

  preencher();
  async function preencher() {
    try {
      const t = await api.get(`/tickets/${ticketId}`);
      if (stNumero) stNumero.textContent = `#${t.id}`;
      if (stStatus) { stStatus.textContent = ROTULO[t.status] ?? t.status; stStatus.className = `badge ${CLASSE[t.status] ?? "badge-cinza"}`; }
      if (acaoEncerrar && t.status === "encerrado") acaoEncerrar.style.display = "none";
    } catch (e) { /* silencioso */ }
  }

  // Responder → rola até a caixa e foca
  if (acaoResponder) acaoResponder.addEventListener("click", () => {
    const area = document.getElementById("areaResponder");
    const campo = document.getElementById("campoResposta");
    if (area) area.scrollIntoView({ behavior: "smooth", block: "center" });
    if (campo) setTimeout(() => campo.focus(), 300);
  });

  // Conversar ao vivo → abre o painel de tempo real (clica na aba)
  if (acaoTempoReal) acaoTempoReal.addEventListener("click", () => {
    const painel = document.getElementById("painelTempoReal");
    const abaTR = document.getElementById("abaTempoReal");
    if (painel?.classList.contains("recolhido") && abaTR) abaTR.click();
  });

  // Encerrar → confirma + PATCH
  if (acaoEncerrar) acaoEncerrar.addEventListener("click", async () => {
    if (!confirm("Encerrar este atendimento? Ele ficará apenas para consulta.")) return;
    try {
      await api.patch(`/tickets/${ticketId}/encerrar`);
      location.reload();
    } catch (err) {
      alert(err.message || "Não foi possível encerrar.");
    }
  });
})();