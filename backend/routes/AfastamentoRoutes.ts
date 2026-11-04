import { Router } from 'express';

import {
  atualizarAfastamento,
  criarAfastamento,
  listarAfastamentos,
  removerAfastamento,
} from '../controllers/AfastamentoController.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

import {
  autorizar,
} from '../middlewares/Autorizar.js';

import {
  validarCorpo,
} from '../middlewares/Validar.js';

import {
  atualizarAfastamentoSchema,
  criarAfastamentoSchema,
} from '../validators/AfastamentoValidator.js';

const router = Router();

/*
 * Contrato definitivo:
 *
 * GET/POST
 * /api/afastamentos/servidor/:servidorId
 *
 * PUT/DELETE
 * /api/afastamentos/:afastamentoId
 *
 * A autorização fina (próprio / chefe consulta / admin)
 * vive no controller.
 */
router.get(
  '/servidor/:servidorId',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  listarAfastamentos
);

router.post(
  '/servidor/:servidorId',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  validarCorpo(
    criarAfastamentoSchema
  ),
  criarAfastamento
);

router.put(
  '/:afastamentoId',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  validarCorpo(
    atualizarAfastamentoSchema
  ),
  atualizarAfastamento
);

router.delete(
  '/:afastamentoId',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  removerAfastamento
);

export default router;
