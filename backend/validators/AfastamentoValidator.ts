import { z } from 'zod';

const afastamentoBase =
  z.object({
    inicio:
      z.coerce.date({
        error:
          'data inicial inválida',
      }),

    fim:
      z.coerce.date({
        error:
          'data final inválida',
      }),

    tipo:
      z.string()
        .trim()
        .max(
          100,
          'tipo muito longo'
        )
        .nullish(),
  })
  .superRefine(
    (dados, ctx) => {
      /*
       * Zero duração também é inválido.
       */
      if (
        dados.fim <=
        dados.inicio
      ) {
        ctx.addIssue({
          code:
            z.ZodIssueCode.custom,

          path: ['fim'],

          message:
            'a data final deve ser posterior à data inicial',
        });
      }
    }
  );

export const criarAfastamentoSchema =
  afastamentoBase;

export const atualizarAfastamentoSchema =
  afastamentoBase;
