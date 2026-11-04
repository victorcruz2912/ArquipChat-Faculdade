import { Router } from 'express';

import {
  atualizarNucleo,
  buscarNucleo,
  criarNucleo,
  desativarNucleo,
  listarNucleos,
  permissoesNucleos,
  reativarNucleo,
} from '../controllers/NucleoController.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

import {
  autorizar,
} from '../middlewares/Autorizar.js';

import {
  ChefeOuAdmin,
} from '../middlewares/ChefeDeNucleo.js';

import {
  validarCorpo,
} from '../middlewares/Validar.js';

import {
  atualizarNucleoSchema,
  criarNucleoSchema,
} from '../validators/NucleoValidator.js';

const router = Router();

/*
 * IMPORTANTE:
 * rota específica antes de /:id.
 */
router.get(
  '/permissoes',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  permissoesNucleos
);

router.get(
  '/',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  listarNucleos
);

router.get(
  '/:id',
  autenticar,
  autorizar(
    'servidor',
    'admin'
  ),
  buscarNucleo
);

/*
 * Admin OU servidor que exerça alguma chefia ativa.
 */
router.post(
  '/',
  autenticar,
  ChefeOuAdmin,
  validarCorpo(
    criarNucleoSchema
  ),
  criarNucleo
);

router.put(
  '/:id',
  autenticar,
  ChefeOuAdmin,
  validarCorpo(
    atualizarNucleoSchema
  ),
  atualizarNucleo
);

router.delete(
  '/:id',
  autenticar,
  ChefeOuAdmin,
  desativarNucleo
);

router.patch(
  '/:id/reativar',
  autenticar,
  ChefeOuAdmin,
  reativarNucleo
);

export default router;
