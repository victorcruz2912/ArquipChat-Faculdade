import { Router } from 'express';
import { listarUsuarios, buscarUsuario, criarAdmin, atualizarUsuario, bloquearUsuario, desbloquearUsuario, } from '../controllers/UsuarioController.js';

import { autenticar } from '../middlewares/Autenticar.js';
import { autorizar } from '../middlewares/Autorizar.js';
import { validarCorpo } from '../middlewares/Validar.js';

import { criarAdminSchema, atualizarUsuarioSchema } from '../validators/UsuarioValidator.js';

const router = Router();

router.get('/', autenticar, autorizar('servidor', 'admin'), listarUsuarios);
router.get('/:id', autenticar, autorizar('servidor', 'admin'), buscarUsuario);

router.post('/', autenticar, autorizar('admin'), validarCorpo(criarAdminSchema), criarAdmin);
router.put('/:id', autenticar, autorizar('admin'), validarCorpo(atualizarUsuarioSchema), atualizarUsuario);

router.patch('/:id/bloquear',    autenticar, autorizar('admin'), bloquearUsuario);
router.patch('/:id/desbloquear', autenticar, autorizar('admin'), desbloquearUsuario);

export default router;