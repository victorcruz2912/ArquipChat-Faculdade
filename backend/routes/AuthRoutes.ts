import { Router } from 'express';
import { login, cadastrar } from '../controllers/AuthController.js';
import { loginSchema, cadastroSchema } from '../validators/AuthValidator.js';

import { autenticar } from '../middlewares/Autenticar.js';
import { validarCorpo } from '../middlewares/Validar.js';

const router = Router();

// Rota protegida, respondendo apenas com token válido

router.get('/eu', autenticar, (req, res) => {
    res.json({ usuario: req.usuario });
  });

// Login
router.post('/login', validarCorpo(loginSchema), login);
router.post('/cadastro', validarCorpo(cadastroSchema), cadastrar);

export default router;