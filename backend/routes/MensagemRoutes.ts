import { Router } from 'express';

import {
  listarMensagensDoTicket,
  confirmarLeituraMensagensDoTicket,
} from '../controllers/MensagemController.js';

import {
  enviarMensagemTempoReal,
} from '../controllers/TempoRealController.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

import {
  receberAnexosResposta,
} from '../middlewares/UploadAnexo.js';

import {
  validarMensagemTempoRealComAnexos,
} from '../validators/TempoRealValidator.js';

const router = Router();

router.get(
  '/:ticketId/mensagens',
  autenticar,
  listarMensagensDoTicket
);

router.patch(
  '/:ticketId/mensagens/vistas',
  autenticar,
  confirmarLeituraMensagensDoTicket
);

router.post(
  '/:ticketId/tempo-real/mensagens',
  autenticar,
  receberAnexosResposta,
  validarMensagemTempoRealComAnexos,
  enviarMensagemTempoReal
);

export default router;
