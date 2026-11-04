import { Router } from 'express';
import { listarAssuntos } from '../controllers/AssuntoController.js';
import { autenticar } from '../middlewares/Autenticar.js';

const router = Router();
router.get('/', autenticar, listarAssuntos);
export default router;