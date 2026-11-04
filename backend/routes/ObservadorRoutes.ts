import { Router } from 'express';
import {
    convidarObservador, listarObservadores, removerObservador,
    listarCandidatosObservador, responderConviteObservador,
} from '../controllers/ObservadorController.js';
import { adicionarObservadorSchema } from '../validators/TicketValidator.js';
import { autenticar } from '../middlewares/Autenticar.js';
import { validarCorpo } from '../middlewares/Validar.js';
const router = Router();
router.get('/:ticketId/observadores/candidatos', autenticar, listarCandidatosObservador);
router.get('/:ticketId/observadores', autenticar, listarObservadores);
router.post('/:ticketId/observadores', autenticar, validarCorpo(adicionarObservadorSchema), convidarObservador);
router.patch('/:ticketId/observadores/convite', autenticar, responderConviteObservador);
router.delete('/:ticketId/observadores/:usuarioId', autenticar, removerObservador);
export default router;
