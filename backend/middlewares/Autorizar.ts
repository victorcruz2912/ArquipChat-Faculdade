import { Request, Response, NextFunction } from 'express';
import { obterServidorOperacional } from '../services/Servidor.js';

export function autorizar(...niveisPermitidos: string[]) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!req.usuario) {
      res.status(401).json({ erro: 'Não autenticado' });
      return;
    }

    if (!niveisPermitidos.includes(req.usuario.nivel)) {
      res.status(403).json({ erro: 'Acesso negado: permissão insuficiente' });
      return;
    }

    if (req.usuario.nivel === 'servidor') {
      try {
        const servidor = await obterServidorOperacional(req.usuario.sub);

        if (!servidor) {
          res.status(403).json({ erro: 'Acesso negado: perfil de servidor inativo ou inexistente' });
          return;
        }
      } catch (erro) {
        console.error('Erro ao verificar servidor operacional:', erro);
        res.status(500).json({ erro: 'Erro ao verificar permissão de servidor' });
        return;
      }
    }

    next();
  };
}
