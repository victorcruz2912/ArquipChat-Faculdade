import { z } from 'zod';
import type { Socket } from 'socket.io';


export const ticketIdSocketSchema =
  z
    .number()
    .int()
    .positive();


export const mensagemSocketSchema =
  z.object({
    ticketId:
      z
        .number()
        .int()
        .positive(),

    conteudo:
      z
        .string()
        .trim()
        .min(
          1,
          'A mensagem não pode ser vazia.'
        )
        .max(
          5000,
          'Mensagem muito longa.'
        ),
  });


export function validarPayloadSocket<T>(
  socket: Socket,
  schema: z.ZodType<T>,
  payload: unknown
): T | null {
  const resultado =
    schema.safeParse(
      payload
    );

  if (!resultado.success) {
    socket.emit(
      'erro_validacao',
      {
        erro:
          'Dados inválidos',

        detalhes:
          resultado.error.issues.map(
            (issue) => ({
              campo:
                issue.path.join('.'),

              mensagem:
                issue.message,
            })
          ),
      }
    );

    return null;
  }

  return resultado.data;
}