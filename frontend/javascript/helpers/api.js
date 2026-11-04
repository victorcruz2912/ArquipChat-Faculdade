// ==============================================================
// api.js — cliente HTTP central do frontend.
// Anexa o token automaticamente e trata o 401 (sessão inválida).
//
// HOJE: token via "Authorization: Bearer" (localStorage).
// META 9 (cookie httpOnly): trocar por credentials:'include' e
//        remover o cabeçalho manual do token (ver comentários abaixo).
// ==============================================================

const API_BASE =
  window.ARQUIP_CONFIG?.apiBase ??
  "/api";

function encerrarSessaoInvalida() {
  localStorage.removeItem(
    "token"
  );
  localStorage.removeItem(
    "usuario"
  );

  window.location.href =
    window.arquipUrl(
      "/login"
    );
}

function criarErroHttp(
  status,
  dados,
  fallback =
    "Erro na requisição"
) {
  const erro =
    new Error(
      dados?.erro ||
      dados?.detalhes?.[0]
        ?.mensagem ||
      fallback
    );

  erro.status =
    status;

  return erro;
}

function tentarJson(
  texto
) {
  if (!texto) {
    return null;
  }

  try {
    return JSON.parse(
      texto
    );
  } catch {
    return null;
  }
}

async function requisicao(
  caminho,
  opcoes = {}
) {
  const token =
    localStorage.getItem(
      "token"
    );

  const cabecalhos = {
    // Só manda Content-Type quando há corpo JSON.
    ...(opcoes.corpo
      ? {
          "Content-Type":
            "application/json",
        }
      : {}),

    ...(token
      ? {
          Authorization:
            `Bearer ${token}`,
        }
      : {}),

    ...(opcoes.cabecalhos ||
      {}),
  };

  const resposta =
    await fetch(
      `${API_BASE}${caminho}`,
      {
        method:
          opcoes.metodo ||
          "GET",

        headers:
          cabecalhos,

        body:
          opcoes.corpo
            ? JSON.stringify(
                opcoes.corpo
              )
            : undefined,

        // META 9:
        // credentials: "include",
      }
    );

  if (
    resposta.status ===
    401
  ) {
    encerrarSessaoInvalida();

    throw criarErroHttp(
      401,
      null,
      "Não autenticado"
    );
  }

  const texto =
    await resposta.text();

  const dados =
    tentarJson(
      texto
    );

  if (!resposta.ok) {
    throw criarErroHttp(
      resposta.status,
      dados
    );
  }

  return dados;
}

/**
 * Envia FormData com XMLHttpRequest porque a API Fetch ainda não
 * oferece progresso de UPLOAD de forma amplamente utilizável.
 *
 * Não definimos Content-Type manualmente: o navegador precisa incluir
 * o boundary correto do multipart/form-data.
 */
function enviarFormulario(
  caminho,
  formulario,
  {
    metodo = "POST",
    onProgresso,
  } = {}
) {
  return new Promise(
    (
      resolve,
      reject
    ) => {
      const token =
        localStorage.getItem(
          "token"
        );

      const xhr =
        new XMLHttpRequest();

      xhr.open(
        metodo,
        `${API_BASE}${caminho}`
      );

      if (token) {
        xhr.setRequestHeader(
          "Authorization",
          `Bearer ${token}`
        );
      }

      xhr.upload.addEventListener(
        "progress",
        (evento) => {
          if (
            !evento.lengthComputable
          ) {
            return;
          }

          onProgresso?.({
            carregado:
              evento.loaded,

            total:
              evento.total,

            proporcao:
              evento.total > 0
                ? evento.loaded /
                  evento.total
                : 0,
          });
        }
      );

      xhr.addEventListener(
        "load",
        () => {
          const dados =
            tentarJson(
              xhr.responseText
            );

          if (
            xhr.status ===
            401
          ) {
            encerrarSessaoInvalida();

            reject(
              criarErroHttp(
                401,
                dados,
                "Não autenticado"
              )
            );

            return;
          }

          if (
            xhr.status < 200 ||
            xhr.status >= 300
          ) {
            reject(
              criarErroHttp(
                xhr.status,
                dados
              )
            );

            return;
          }

          resolve(
            dados
          );
        }
      );

      xhr.addEventListener(
        "error",
        () => {
          reject(
            new Error(
              "Falha de rede durante o envio."
            )
          );
        }
      );

      xhr.addEventListener(
        "abort",
        () => {
          reject(
            new Error(
              "Envio cancelado."
            )
          );
        }
      );

      xhr.send(
        formulario
      );
    }
  );
}

async function requisicaoBlob(
  caminho
) {
  const token =
    localStorage.getItem(
      "token"
    );

  const resposta =
    await fetch(
      `${API_BASE}${caminho}`,
      {
        headers: {
          ...(token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {}),
        },

        // META 9:
        // credentials: "include",
      }
    );

  if (
    resposta.status ===
    401
  ) {
    encerrarSessaoInvalida();

    throw criarErroHttp(
      401,
      null,
      "Não autenticado"
    );
  }

  if (!resposta.ok) {
    const texto =
      await resposta.text();

    throw criarErroHttp(
      resposta.status,
      tentarJson(
        texto
      ),
      "Não foi possível baixar o arquivo."
    );
  }

  return resposta.blob();
}

const api = {
  get:
    (caminho) =>
      requisicao(
        caminho
      ),

  post:
    (
      caminho,
      corpo
    ) =>
      requisicao(
        caminho,
        {
          metodo:
            "POST",
          corpo,
        }
      ),

  put:
    (
      caminho,
      corpo
    ) =>
      requisicao(
        caminho,
        {
          metodo:
            "PUT",
          corpo,
        }
      ),

  patch:
    (
      caminho,
      corpo
    ) =>
      requisicao(
        caminho,
        {
          metodo:
            "PATCH",
          corpo,
        }
      ),

  del:
    (caminho) =>
      requisicao(
        caminho,
        {
          metodo:
            "DELETE",
        }
      ),

  postForm:
    (
      caminho,
      formulario,
      opcoes
    ) =>
      enviarFormulario(
        caminho,
        formulario,
        {
          ...opcoes,
          metodo:
            "POST",
        }
      ),

  blob:
    (caminho) =>
      requisicaoBlob(
        caminho
      ),
};
