// ELEMENTOS DA TELA

const botaoReiniciar = document.querySelector(".botao-icone");
const listaMensagens = document.querySelector(".lista-mensagens");
const horaMensagem = document.getElementById("hora-mensagem");


// FUNÇÕES

function obterHorarioAtual() {
    const agora = new Date();

    return agora.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit"
    });
}

function atualizarHorarioMensagem() {
    horaMensagem.textContent = obterHorarioAtual();
}

function reiniciarChat() {
    const horarioAtual = obterHorarioAtual();

    listaMensagens.innerHTML = `
        <div class="mensagem-atendente">
            <div class="foto-mensagem">
                <img
                    src="../recursos/imagens/atendente-arquivo.png"
                    alt="ArquipChat"
                >
            </div>

            <div class="conteudo-atendente">
                <div class="balao-atendente">
                    <p>
                        <strong>Olá! 👋</strong><br>
                        Sou o ArquipChat. Posso ajudar com documentos,
                        financeiro, suporte técnico ou encaminhar você
                        para um atendente.
                    </p>
                </div>

                <span class="hora-mensagem">
                    ${horarioAtual}
                </span>
            </div>
        </div>
    `;
}


// EVENTOS

atualizarHorarioMensagem();

botaoReiniciar.addEventListener("click", reiniciarChat);