import { Router } from 'express';

import {
  alterarPapel,
  desvincularServidor,
  listarEquipeDoNucleo,
  transferirTitularidade,
  vincularServidor,
} from '../controllers/NucleoServidorController.js';

import { autenticar } from '../middlewares/Autenticar.js';
import { ChefeDeNucleo } from '../middlewares/ChefeDeNucleo.js';
import { autorizar } from '../middlewares/Autorizar.js';
import { validarCorpo } from '../middlewares/Validar.js';

import {
  alterarPapelSchema,
  transferirTitularidadeSchema,
  vincularSchema,
} from '../validators/NucleoServidorValidator.js';

const router = Router();

router.get(
  '/:nucleoId/servidores',
  autenticar,
  autorizar('servidor', 'admin'),
  listarEquipeDoNucleo
);

router.post(
  '/:nucleoId/servidores',
  autenticar,
  ChefeDeNucleo,
  validarCorpo(vincularSchema),
  vincularServidor
);

router.patch(
  '/:nucleoId/servidores/:servidorId',
  autenticar,
  ChefeDeNucleo,
  validarCorpo(alterarPapelSchema),
  alterarPapel
);

router.delete(
  '/:nucleoId/servidores/:servidorId',
  autenticar,
  ChefeDeNucleo,
  desvincularServidor
);

/*
 * AC-026:
 * troca formal da titularidade.
 *
 * Mantida admin-only neste momento para impedir que
 * uma chefia interina transfira permanentemente a titularidade.
 */
router.patch(
  '/:nucleoId/titular',
  autenticar,
  autorizar('admin'),
  validarCorpo(transferirTitularidadeSchema),
  transferirTitularidade
);

export default router;
