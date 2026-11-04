import { Router, Response } from 'express';

const router = Router();

interface Pagina {
  view: string;
  layout?: string;        // arquivo .ejs (relativo a frontend/paginas)
  titulo: string;
  sidebar?: string;
  css?: string;
  cssComponentes?: string[];
  js?: string[];
}

const JS_BASE = ['/javascript/helpers/api.js', '/javascript/helpers/auth.js', '/javascript/helpers/tema.js'];

const paginas: Record<string, Pagina> = {

  '/login': {
    view: 'utils/login',
    layout: 'layout-publico',
    titulo: 'Entrar',
    css: '/css/paginas/utils/login.css',
    js: ['/javascript/paginas/utils/login.js'],
  },

  '/cadastro': {
    view: 'utils/cadastro',
    layout: 'layout-publico',
    titulo: 'Criar Conta',
    css: '/css/paginas/utils/cadastro.css',
    js: ['/javascript/paginas/utils/cadastro.js'], 
},

  '/esqueciSenha': { 
    view: 'helpers/esqueciSenha',  
    layout: 'layout-publico',
    titulo: 'Esqueci Minha Senha', 
    css: '/css/helpers/esqueciSenha.css', 
    js: ['/javascript/helpers/esqueciSenha.js'], 
},

  '/redefinirSenha': { 
    view: 'helpers/redefinirSenha',  
    layout: 'layout-publico',
    titulo: 'Redefinir Senha', 
    css: '/css/helpers/redefinirSenha.css', 
    js: ['/javascript/helpers/redefinirSenha.js'], 
},

  '/homeUsuario': {
    view: 'home/homeUsuario',
    titulo: 'Meus Atendimentos',
    css: '/css/paginas/home/homeUsuario.css',
    js: ['/javascript/paginas/home/homeUsuario.js',
         '/javascript/paginas/utils/socketFila.js' 
    ], 
},

  '/homeServidor': {
    view: 'home/homeServidor',
    titulo: 'Meus Atendimentos',
    css: '/css/paginas/home/homeServidor.css',
    cssComponentes: ['/css/componentes/listagem.css'],
    sidebar: 'servidor-externo',
    js: ['/javascript/paginas/home/homeServidor.js',
         '/javascript/paginas/utils/socketFila.js'
    ],
  },

  '/homeAtendente': {
    view: 'home/homeAtendente',
    titulo: 'Meus Atendimentos',
    css: '/css/paginas/home/homeAtendente.css',
    cssComponentes: ['/css/componentes/listagem.css'],
    sidebar: 'atendente',
    js: ['/javascript/paginas/home/homeAtendente.js',
         '/javascript/paginas/utils/socketFila.js'
    ],
  },

  '/usuarios': {
    view: 'municipe/usuarios',
    titulo: 'Usuários',
    css: '/css/paginas/municipe/usuarios.css',
    cssComponentes: ['/css/componentes/listagem.css'],
    sidebar: 'atendente',
    js: ['/javascript/paginas/municipe/usuarios.js'],
  },

  '/servidores': {
    view: 'servidor/servidores',
    titulo: 'Servidores',
    css: '/css/paginas/servidor/servidores.css',
    cssComponentes: ['/css/componentes/listagem.css'],
    sidebar: 'atendente',
    js: ['/javascript/paginas/servidor/servidores.js'],
  },

  '/nucleos': {
    view: 'servidor/nucleos',
    titulo: 'Núcleos',
    css: '/css/paginas/servidor/nucleos.css',
    cssComponentes: ['/css/componentes/listagem.css'],
    sidebar: 'atendente',
    js: ['/javascript/paginas/servidor/nucleos.js'],
  },

  '/novoAtendimento': {
    view: 'municipe/novoAtendimento',
    titulo: 'Novo chamado',
    css: '/css/paginas/municipe/novoAtendimento.css',
    js: [
      '/javascript/paginas/municipe/novoAtendimento.js',
    ],
  },

  '/ticket': {
    view: 'ticket/ticket',
    titulo: 'Atendimento',
    css: '/css/paginas/ticket/ticket.css',
    js: ['/javascript/paginas/ticket/timeline.js',
      '/javascript/paginas/ticket/ticket.js',
      '/javascript/paginas/ticket/observadores.js',
      '/javascript/paginas/ticket/tempoReal.js',
    ],
  },
  // ... as demais telas
};

function renderPagina(res: Response, chave: string) {
  const p = paginas[chave];
  res.render(p.view, {
    layout: p.layout ?? 'layout',
    page: chave.slice(1),
    titulo: p.titulo,
    cssPagina: p.css ?? null,
    cssComponentes: p.cssComponentes ?? [],
    sidebar: p.sidebar ?? null,
    jsBase: p.layout === 'layout-publico' ? [] : JS_BASE,
    jsPagina: p.js ?? [],
  });
}

// registra TODAS as rotas de página num laço — DRY, igual ao seu index.php
for (const caminho of Object.keys(paginas)) {
  router.get(caminho, (req, res) => renderPagina(res, caminho));
}

router.get('/', (req, res) => {
  res.redirect(`${req.baseUrl}/login`);
});

export default router;