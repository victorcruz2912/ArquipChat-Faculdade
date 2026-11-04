import { z } from 'zod';

export const criarServidorSchema = z.object({
  nome: z.string().trim().min(1).max(100),
  email: z.string().trim().email('email inválido').max(100),
  senha: z.string().min(8, 'senha deve ter ao menos 8 caracteres').max(72),
  cargo: z.string().trim().min(1).max(100),
  matricula: z.string().trim().max(50).optional(),
  afiliacao: z.string().trim().max(100).optional(),
});

export const atualizarServidorSchema = z.object({
    cargo: z.string().trim().min(1).max(100).optional(),
    matricula: z.string().trim().max(50).optional(),
  });

export const disponibilidadeSchema = z.object({
  disponibilidade: z.enum(['disponivel', 'ocupado', 'ausente']),
});