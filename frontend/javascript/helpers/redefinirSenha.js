const formulario = document.getElementById("formRedefinirSenha");

const campoNovaSenha = document.getElementById("nova-senha");
const campoConfirmarSenha = document.getElementById("confirmar-senha");

const mensagemErro = document.getElementById("statusSenha");

const botoesOlho = document.querySelectorAll(".btn-olho");

botoesOlho.forEach(botao => {
    botao.addEventListener("click", alternarVisibilidadeSenha);
});

formulario.addEventListener("submit", validarSenha);


// MOSTRAR / OCULTAR SENHA

function alternarVisibilidadeSenha(evento) {

    const botao = evento.currentTarget;

    const input = botao.parentElement.querySelector("input");

    const icone = botao.querySelector("i");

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



// Validar a Senha


function validarSenha(evento) {

    evento.preventDefault();

    mensagemErro.textContent = "";

    const senha = campoNovaSenha.value;
    const confirmarSenha = campoConfirmarSenha.value;

    // MÍNIMO DE 8 CARACTERES

    if (senha.length < 8) {

        mensagemErro.textContent =
            "A senha deve ter no mínimo 8 caracteres.";

        mensagemErro.style.color = "#dc3545";

        campoNovaSenha.focus();

        return;
    }


    // LETRA MAIÚSCULA

    if (!/[A-Z]/.test(senha)) {

        mensagemErro.textContent =
            "A senha deve conter pelo menos uma letra maiúscula.";

        mensagemErro.style.color = "#dc3545";

        campoNovaSenha.focus();

        return;
    }


    // NÚMERO

    if (!/[0-9]/.test(senha)) {

        mensagemErro.textContent =
            "A senha deve conter pelo menos um número.";

        mensagemErro.style.color = "#dc3545";

        campoNovaSenha.focus();

        return;
    }


    // CARACTERE ESPECIAL

    if (!/[!@#$%^&*(),.?":{}|<>_\-\\[\]\/+=~`';]/.test(senha)) {

        mensagemErro.textContent =
            "A senha deve conter pelo menos um caractere especial.";

        mensagemErro.style.color = "#dc3545";

        campoNovaSenha.focus();

        return;
    }


    // CONFIRMAR SENHA

    if (senha !== confirmarSenha) {

        mensagemErro.textContent =
            "As senhas não coincidem.";

        mensagemErro.style.color = "#dc3545";

        campoConfirmarSenha.focus();

        return;
    }


    // SENHA APROVADA

    mensagemErro.textContent =
        "Senha válida! As senhas coincidem.";

    mensagemErro.style.color = "#198754";

}