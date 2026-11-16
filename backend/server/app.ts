import { BASE_PATH, comBasePath, SOCKET_PATH } from '../config/ambiente.js';

import express from 'express';
import expressLayouts from 'express-ejs-layouts';
import cors from 'cors';
import path from 'node:path';

import paginasRoutes from '../routes/PaginasRoutes.js';
import authRoutes from '../routes/AuthRoutes.js';
import usuarioRoutes from '../routes/UsuarioRoutes.js';
import servidorRoutes from '../routes/ServidorRoutes.js';
import nucleoRoutes from '../routes/NucleoRoutes.js';
import nucleoServidorRoutes from '../routes/NucleoServidorRoutes.js';
import ticketRoutes from '../routes/TicketRoutes.js';
import referenciaExternaRoutes from '../routes/ReferenciaExternaRoutes.js';
import afastamentoRoutes from '../routes/AfastamentoRoutes.js';
import observadorRoutes from '../routes/ObservadorRoutes.js';
import assuntoRoutes from '../routes/AssuntoRoutes.js';
import mensagemRoutes from '../routes/MensagemRoutes.js';
import anexoRoutes from '../routes/AnexoRoutes.js';
import notificacaoRoutes from '../routes/NotificacaoRoutes.js';

import { assetVersionado } from '../config/recursos.js';
import { RAIZ_FRONTEND } from '../config/caminhos.js';

const app = express();

// Não divulgar o cabeçalho X-Powered-By
app.disable('x-powered-by');

// Origens autorizadas para CORS
const origensPermitidas = new Set(
  (process.env.CORS_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origem) => origem.trim())
    .filter(Boolean)
);

app.use(cors({
  origin: (origem, callback) => {
    if (!origem || origensPermitidas.has(origem)) {
      return callback(null, true);
    }

    return callback(null, false);
  }
}));

app.use(express.json({ limit: '10kb' }));

// ── EJS + layout ────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set(
  'views',
  path.join(RAIZ_FRONTEND, 'paginas')
);

app.use(expressLayouts);
app.set('layout', 'layout');

app.use((req, res, next) => {
  res.locals.basePath = BASE_PATH;
  res.locals.url = comBasePath;
  res.locals.socketPath = SOCKET_PATH;

  res.locals.assetVersionado = (caminho: string) =>
    comBasePath(assetVersionado(caminho));

  next();
});

// ── Estáticos (css / javascript / recursos) ─────────────────
app.use(
  comBasePath('/css'),
  express.static(path.join(RAIZ_FRONTEND, 'css'))
);

app.use(
  comBasePath('/javascript'),
  express.static(path.join(RAIZ_FRONTEND, 'javascript'))
);

app.use(
  comBasePath('/recursos'),
  express.static(path.join(RAIZ_FRONTEND, 'recursos'))
);

// ── Rotas da API ────────────────────────────────────────────
app.use(comBasePath('/api/auth'), authRoutes);
app.use(comBasePath('/api/usuarios'), usuarioRoutes);
app.use(comBasePath('/api/servidores'), servidorRoutes);
app.use(comBasePath('/api/notificacoes'), notificacaoRoutes);
app.use(comBasePath('/api/nucleos'), nucleoRoutes);
app.use(comBasePath('/api/nucleos'), nucleoServidorRoutes);
app.use(comBasePath('/api/tickets'), ticketRoutes);
app.use(comBasePath('/api/referencias-externas'), referenciaExternaRoutes);
app.use(comBasePath('/api/afastamentos'), afastamentoRoutes);
app.use(comBasePath('/api/tickets'), mensagemRoutes);
app.use(comBasePath('/api/anexos'), anexoRoutes);
app.use(comBasePath('/api/tickets'), observadorRoutes);
app.use(comBasePath('/api/assuntos'), assuntoRoutes);

app.use(BASE_PATH || '/', paginasRoutes);

// ── Health check da API ─────────────────────────────────────
app.get(comBasePath('/api'), (req, res) => {
  res.json({ mensagem: 'ArquipChat API no ar (TypeScript)' });
});

export default app;