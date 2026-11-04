import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('email inválido'),
  senha: z.string().min(1, 'senha é obrigatória'),
});

export const cadastroSchema = z.object({
  nome: z.string().trim()
    .min(2, 'nome muito curto')
    .max(100)
    .regex(/^[A-Za-zÀ-ÿ]+(?:[ '\-][A-Za-zÀ-ÿ]+)*$/, 'nome inválido (use apenas letras)')
    .refine((v) => (v.match(/[A-Za-zÀ-ÿ]/g) || []).length >= 2, 'nome precisa ter ao menos 2 letras'),
  email: z.string().trim().email('email inválido').max(100),
  senha: z.string().min(8, 'senha deve ter ao menos 8 caracteres').max(72),
  afiliacao: z.string().trim().max(100).nullish(),
});