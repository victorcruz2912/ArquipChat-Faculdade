import { Request, Response, NextFunction } from 'express';
import { ZodType } from 'zod';

export function validarCorpo(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const resultado = schema.safeParse(req.body);

    if (!resultado.success) {
      res.status(400).json({
        erro: 'Dados inválidos',
        detalhes: resultado.error.issues.map((i) => ({
          campo: i.path.join('.'),
          mensagem: i.message,
        })),
      });
      return;
    }

    req.body = resultado.data;
    next();
  };
}