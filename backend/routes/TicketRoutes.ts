import {
  Router,
} from 'express';

import {
  assumirTicket,
  buscarTicket,
  cancelarTicket,
  criarTicket,
  encerrarTicket,
  listarFila,
  listarMeusTickets,
  listarTickets,
  listarTicketsAtendente,
  marcarTicketPendente,
  responderTicket,
  retomarTicket,
} from '../controllers/TicketController.js';

import {
  autorizar,
} from '../middlewares/Autorizar.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

import {
  receberAnexos,
  receberAnexosResposta,
} from '../middlewares/UploadAnexo.js';

import {
  validarRespostaComAnexos,
} from '../validators/AnexoValidator.js';

import {
  validarNovoTicketComAnexos,
} from '../validators/TicketAnexoValidator.js';

const router =
  Router();

/*
 * Rotas específicas antes de /:id.
 */
router.get(
  '/meus',
  autenticar,
  listarMeusTickets
);

router.get(
  '/fila',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  listarFila
);

router.get(
  '/painel',
  autenticar,
  listarTicketsAtendente
);

router.patch(
  '/:id/assumir',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  assumirTicket
);

router.patch(
  '/:id/pendente',
  autenticar,
  marcarTicketPendente
);

router.patch(
  '/:id/retomar',
  autenticar,
  retomarTicket
);

router.patch(
  '/:id/cancelar',
  autenticar,
  cancelarTicket
);

router.patch(
  '/:id/encerrar',
  autenticar,
  encerrarTicket
);

router.post(
  '/:id/respostas',
  autenticar,
  receberAnexosResposta,
  validarRespostaComAnexos,
  responderTicket
);

/*
 * Genéricas depois.
 */
router.get(
  '/',
  autenticar,
  autorizar(
    'admin'
  ),
  listarTickets
);

router.get(
  '/:id',
  autenticar,
  buscarTicket
);

router.post(
  '/',
  autenticar,
  receberAnexos,
  validarNovoTicketComAnexos,
  criarTicket
);

export default router;
