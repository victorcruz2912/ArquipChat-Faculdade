import { z } from 'zod';

export const criarTicketSchema =
  z.object({
    titulo:
      z.string()
        .trim()
        .min(
          3,
          'título muito curto'
        )
        .max(100)
        .refine(
          (valor) =>
            /[A-Za-zÀ-ÿ]/.test(
              valor
            ),
          'título precisa conter texto'
        ),

    assuntoId:
      z.number()
        .int()
        .positive(
          'selecione um assunto'
        ),

    descricao:
      z.string()
        .trim()
        .min(
          1,
          'descrição é obrigatória'
        )
        .max(5000),

    referenciaExterna:
      z.object({
        numeroExterno:
          z.string()
            .trim()
            .min(
              1,
              'informe a referência externa'
            )
            .max(100),
      })
      .optional(),
  });

export const adicionarObservadorSchema =
  z.object({
    usuarioId:
      z.number()
        .int()
        .positive(
          'informe o usuário a observar'
        ),
  });

export const responderSchema =
  z.object({
    /*
     * O banco continua com Mensagem.conteudo String (NOT NULL).
     * Para mensagem somente com anexo, persistimos string vazia.
     * A regra texto OU anexo é validada após o Multer.
     */
    conteudo:
      z.string()
        .trim()
        .max(5000)
        .optional()
        .default(''),
  });
