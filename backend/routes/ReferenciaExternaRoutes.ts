import { Router } from 'express';

import {
  listarCatalogoReferencias,
} from '../controllers/ReferenciaExternaController.js';

import {
  autenticar,
} from '../middlewares/Autenticar.js';

const router = Router();

router.get(
  '/catalogo',
  autenticar,
  listarCatalogoReferencias
);

export default router;
