import { Router } from 'express';
import { listarServidores, buscarServidor, meuPerfilServidor, criarServidor, atualizarServidor, reativarServidor, alterarDisponibilidade, desativarServidor, } from '../controllers/ServidorController.js';

import { autenticar } from '../middlewares/Autenticar.js';
import { autorizar } from '../middlewares/Autorizar.js';
import { validarCorpo } from '../middlewares/Validar.js';

import { criarServidorSchema, atualizarServidorSchema, disponibilidadeSchema } from '../validators/ServidorValidator.js';

const router = Router();

// ServidorRoutes.ts — escritas (interino: admin; vira "chefe ou admin" no Tipo 2)

router.get('/', autenticar, autorizar('servidor', 'admin'), listarServidores);
router.get('/eu', autenticar, meuPerfilServidor);
router.get('/:id', autenticar, autorizar('servidor', 'admin'), buscarServidor);

router.post('/', autenticar, autorizar('admin'), validarCorpo(criarServidorSchema), criarServidor);

router.put('/:id', autenticar, autorizar('admin'), validarCorpo(atualizarServidorSchema), atualizarServidor);

router.patch('/:id/disponibilidade', autenticar, autorizar('servidor', 'admin'), validarCorpo(disponibilidadeSchema), alterarDisponibilidade);
router.patch('/:id/reativar', autenticar, autorizar('admin'), reativarServidor);

router.delete('/:id', autenticar, autorizar('admin'), desativarServidor);

export default router;