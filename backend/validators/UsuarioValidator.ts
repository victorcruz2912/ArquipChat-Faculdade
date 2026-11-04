import { z } from 'zod';

export const criarAdminSchema = z.object({
  nome: z.string().trim().min(1).max(100),
  email: z.string().trim().email('email inválido').max(100),
  senha: z.string().min(8, 'senha deve ter ao menos 8 caracteres').max(72),
  afiliacao: z.string().trim().max(100).optional(),
});

export const atualizarUsuarioSchema = z.object({
  nome: z.string().trim().min(1).max(100).optional(),
  email: z.string().trim().email('email inválido').max(100).optional(),
  afiliacao: z.string().trim().max(100).optional(),
});