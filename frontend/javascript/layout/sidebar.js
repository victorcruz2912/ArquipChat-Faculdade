// Sidebar geral: navegação real e estado persistente por rota.
(function () {
    const corpo = document.body;
    const botaoRecolher = document.getElementById('toggleSidebar');
    if (!botaoRecolher) return;

    const CHAVE = 'menuRecolhido';
    const ehTelaTrabalho = corpo.classList.contains('pagina-ticket');
    const salvo = localStorage.getItem(CHAVE);
    const recolher = salvo === null ? ehTelaTrabalho : salvo === '1';
    corpo.classList.toggle('menu-recolhido', recolher);
    atualizarBotaoRecolher();

    botaoRecolher.addEventListener('click', () => {
        const recolhido = corpo.classList.toggle('menu-recolhido');
        localStorage.setItem(CHAVE, recolhido ? '1' : '0');
        atualizarBotaoRecolher();
    });

    function atualizarBotaoRecolher() {
        const recolhido = corpo.classList.contains('menu-recolhido');
        botaoRecolher.title = recolhido ? 'Expandir menu' : 'Recolher menu';
        botaoRecolher.setAttribute('aria-label', botaoRecolher.title);
    }

    // Destaque é derivado da URL, e não de um clique: funciona após F5 e no histórico.
    function marcarRotaAtiva() {
        const atual = window.location.pathname.replace(/\/+$/, '') || '/';
        const visao = new URLSearchParams(window.location.search).get('visao') || '';

        document.querySelectorAll('.sidebar [data-sidebar-rota]').forEach((link) => {
            const destino = new URL(link.href, window.location.href);
            const mesmaRota = destino.pathname.replace(/\/+$/, '') === atual;
            const mesmaVisao = (destino.searchParams.get('visao') || '') === visao;
            const ativo = mesmaRota && mesmaVisao;
            link.classList.toggle('active', ativo);
            if (ativo) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });
    }
    marcarRotaAtiva();
    window.addEventListener('popstate', marcarRotaAtiva);
    document.addEventListener('arquip:sidebar-atualizar', marcarRotaAtiva);

    // Botões da sidebar reutilizam a central de notificações já existente.
    document.querySelectorAll('[data-sidebar-notificacoes]').forEach((botao) => {
        botao.addEventListener('click', () => {
            const abrirNotificacoes = document.getElementById('btnNotificacoes');
            abrirNotificacoes?.click();
        });
    });

    const ajuda = document.getElementById('sidebarAjudaDialog');
    document.querySelectorAll('[data-sidebar-ajuda]').forEach((botao) => {
        botao.addEventListener('click', () => {
            if (ajuda && !ajuda.open) ajuda.showModal();
        });
    });
    ajuda?.querySelector('[data-sidebar-fechar-ajuda]')?.addEventListener('click', () => ajuda.close());
    ajuda?.addEventListener('click', (evento) => {
        if (evento.target === ajuda) ajuda.close();
    });
})();
