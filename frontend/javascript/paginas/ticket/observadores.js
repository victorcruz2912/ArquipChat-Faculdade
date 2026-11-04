/* Convites de observação — integração isolada por evento arquip:ticket-contexto. */
(() => {
    const ticketId = Number(new URLSearchParams(location.search).get('ticket'));
    const sessao = usuarioAtual();
    const secao = document.getElementById('ticketObservadoresSecao');
    const lista = document.getElementById('ticketObservadoresLista');
    const botao = document.getElementById('btnConvidarObservador');
    const dialogo = document.getElementById('modalConvidarObservador');
    const busca = document.getElementById('buscarObservador');
    const resultados = document.getElementById('resultadoBuscaObservador');
    if (!ticketId || !sessao || !secao || !lista || !botao || !dialogo) return;
    let podeConvidar = false;
    let versaoBusca = 0;
    let timer = null;
    const colocarTexto = (pai, texto, tag = 'span') => {
        const elemento = document.createElement(tag); elemento.textContent = texto;
        pai.appendChild(elemento); return elemento;
    };
    async function atualizarLista() {
        try {
            const itens = await api.get(`/tickets/${ticketId}/observadores`);
            lista.replaceChildren();
            if (!itens?.length) colocarTexto(lista, 'Nenhum observador ainda.');
            for (const item of itens || []) {
                const container = document.createElement('div');
                container.className = 'ticket-observadores-item';
                colocarTexto(container, item.usuario?.nome || 'Usuário');
                if (item.status !== 'aceito') colocarTexto(container, 'Convite pendente', 'small');
                if (podeConvidar || Number(item.usuarioId) === Number(sessao.sub)) {
                    const remover = colocarTexto(container, '×', 'button');
                    remover.type = 'button'; remover.title = 'Remover observador ou convite';
                    remover.addEventListener('click', async () => {
                        if (!confirm('Remover este observador/convite?')) return;
                        try { await api.del(`/tickets/${ticketId}/observadores/${item.usuarioId}`); await atualizarLista(); }
                        catch (erro) { alert(erro.message || 'Não foi possível remover.'); }
                    });
                }
                lista.appendChild(container);
            }
        } catch (erro) {
            lista.replaceChildren(); colocarTexto(lista, 'Não foi possível carregar observadores.');
        }
    }
    document.addEventListener('arquip:ticket-contexto', (evento) => {
        const t = evento.detail;
        if (Number(t?.id) !== ticketId) return;
        const encerrado = ['encerrado', 'cancelado'].includes(t.status);
        podeConvidar = !encerrado &&
            (Number(t.usuarioId) === Number(sessao.sub) ||
                Number(t.servidorUsuarioId) === Number(sessao.sub));
        // Permissão real é sempre conferida pelo backend.
        botao.hidden = !podeConvidar;
        secao.hidden = false;
        void atualizarLista();
    });
    botao.addEventListener('click', () => { resultados.replaceChildren(); busca.value = ''; dialogo.showModal(); busca.focus(); });
    busca.addEventListener('input', () => {
        clearTimeout(timer);
        const nome = busca.value.trim(); const minhaVersao = ++versaoBusca;
        resultados.replaceChildren();
        if (nome.length < 3) { colocarTexto(resultados, 'Digite pelo menos 3 letras.'); return; }
        timer = setTimeout(async () => {
            try {
                const usuarios = await api.get(`/tickets/${ticketId}/observadores/candidatos?nome=${encodeURIComponent(nome)}`);
                if (minhaVersao !== versaoBusca) return;
                resultados.replaceChildren();
                if (!usuarios.length) colocarTexto(resultados, 'Nenhum nome encontrado.');
                for (const usuario of usuarios) {
                    const opcao = document.createElement('button'); opcao.type = 'button'; opcao.className = 'ticket-observadores-candidato';
                    colocarTexto(opcao, usuario.nome);
                    colocarTexto(opcao, usuario.nivel === 'servidor' ? 'Servidor' : usuario.nivel === 'admin' ? 'Administrador' : 'Usuário', 'small');
                    opcao.addEventListener('click', async () => {
                        opcao.disabled = true;
                        try {
                            await api.post(`/tickets/${ticketId}/observadores`, { usuarioId: usuario.id });
                            dialogo.close(); await atualizarLista();
                        } catch (erro) { alert(erro.message || 'Não foi possível enviar o convite.'); opcao.disabled = false; }
                    });
                    resultados.appendChild(opcao);
                }
            } catch (erro) { if (minhaVersao === versaoBusca) { resultados.replaceChildren(); colocarTexto(resultados, erro.message || 'Erro na busca.'); } }
        }, 300);
    });
})();
