import { z } from 'zod';

export const vincularSchema = z.object({
  servidorId: z.number().int().positive(),
  papel: z.enum(['atendente', 'titular', 'suplente']),
});

export const alterarPapelSchema = z.object({
  papel: z.enum(['atendente', 'titular', 'suplente']),
});

export const transferirTitularidadeSchema =
  z.object({
    novoTitularServidorId:
      z.number()
        .int()
        .positive(),
  });