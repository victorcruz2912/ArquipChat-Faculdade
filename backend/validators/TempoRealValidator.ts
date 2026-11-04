import {
    Request,
    Response,
    NextFunction,
  } from 'express';
  
  import { z } from 'zod';
  
  import {
    arquivosRecebidos,
    limparUploadsTemporarios,
  } from '../middlewares/UploadAnexo.js';
  
  const mensagemTempoRealSchema =
    z.object({
      conteudo:
        z.string()
          .trim()
          .max(
            5000,
            'A mensagem pode ter no máximo 5000 caracteres.'
          )
          .optional()
          .default(''),
    });
  
  /**
   * Valida JSON ou multipart/form-data depois do Multer.
   *
   * Invariante:
   * - texto OU anexo precisa existir;
   * - texto vazio é permitido quando há anexo;
   * - anexos vazios são permitidos quando há texto.
   */
  export async function validarMensagemTempoRealComAnexos(
    req: Request,
    res: Response,
    next: NextFunction
  ) {
    const resultado =
      mensagemTempoRealSchema.safeParse(
        req.body
      );
  
    if (!resultado.success) {
      await limparUploadsTemporarios(req);
  
      res.status(400).json({
        erro: 'Dados inválidos',
        detalhes:
          resultado.error.issues.map(
            (item) => ({
              campo:
                item.path.join('.'),
              mensagem:
                item.message,
            })
          ),
      });
  
      return;
    }
  
    req.body = resultado.data;
  
    const arquivos =
      arquivosRecebidos(req);
  
    const temTexto =
      resultado.data.conteudo.length > 0;
  
    if (
      !temTexto &&
      arquivos.length === 0
    ) {
      await limparUploadsTemporarios(req);
  
      res.status(400).json({
        erro:
          'A mensagem precisa conter texto ou pelo menos um anexo.',
      });
  
      return;
    }
  
    next();
  }
  