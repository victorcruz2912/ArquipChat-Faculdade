import {
  Router,
} from 'express';

import {
  contarMinhasNaoLidas,
  listarMinhasNotificacoes,
  marcarNotificacaoComoLida,
  marcarNotificacoesDoTicketComoLidas,
  marcarTodasComoLidas,
} from '../controllers/NotificacaoController.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

const router =
  Router();

router.get(
  '/',
  autenticar,
  listarMinhasNotificacoes
);

router.get(
  '/nao-lidas',
  autenticar,
  contarMinhasNaoLidas
);

router.patch(
  '/lidas',
  autenticar,
  marcarTodasComoLidas
);

router.patch(
  '/ticket/:ticketId/lidas',
  autenticar,
  marcarNotificacoesDoTicketComoLidas
);

router.patch(
  '/:id/lida',
  autenticar,
  marcarNotificacaoComoLida
);

export default router;
