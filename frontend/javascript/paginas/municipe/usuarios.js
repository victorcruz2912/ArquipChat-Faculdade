// Página de listagem de usuários (somente equipe).
if (!protegerPagina()) { throw new Error("redirecionando para login"); }
if (typeof exigirNivel === "function") exigirNivel("servidor", "admin");

const listaUsuarios = document.getElementById("listaUsuarios");
const estadoVazio = document.getElementById("estadoVazio");
const estadoCarregando = document.getElementById("estadoCarregando");

const NIVEL_ROTULO = { cidadao: "Cidadão", servidor: "Servidor", admin: "Administrador" };
const NIVEL_CLASSE = { cidadao: "badge-cinza", servidor: "badge-azul", admin: "badge-verde" };

carregar();

async function carregar() {
  estadoCarregando.hidden = false;
  estadoVazio.hidden = true;
  listaUsuarios.innerHTML = "";
  try {
    const usuarios = await api.get("/usuarios");
    renderizar(usuarios);
  } catch (e) {
    estadoCarregando.textContent = "Não foi possível carregar os usuários.";
    return;
  } finally {
    estadoCarregando.hidden = true;
  }
}

function renderizar(usuarios) {
  listaUsuarios.innerHTML = "";
  if (usuarios.length === 0) { estadoVazio.hidden = false; return; }
  estadoVazio.hidden = true;

  for (const u of usuarios) {
    const tr = document.createElement("tr");
    tr.className = "linha-ticket";
    tr.innerHTML = `
      <td class="col-id">#${u.id}</td>
      <td class="col-titulo"><strong>${escapar(u.nome)}</strong></td>
      <td class="col-assunto">${escapar(u.email)}</td>
      <td class="col-status"><span class="badge ${NIVEL_CLASSE[u.nivel] ?? "badge-cinza"}">${NIVEL_ROTULO[u.nivel] ?? u.nivel}</span></td>
      <td class="col-data">${formatarData(u.criadoEm)}</td>
    `;
    listaUsuarios.appendChild(tr);
  }
}

function escapar(t) { const d = document.createElement("div"); d.textContent = t ?? ""; return d.innerHTML; }
function formatarData(iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") : ""; }