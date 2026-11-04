import { z } from 'zod';

export const criarNucleoSchema = z.object({
  nome: z.string().trim().min(1, 'nome é obrigatório').max(100),
  sigla: z.string().trim().min(1, 'sigla é obrigatória').max(50),
  email: z.string().trim().email('email inválido').max(100),
  descricao: z.string().trim().max(2000).optional(),
});

export const atualizarNucleoSchema = criarNucleoSchema.partial();