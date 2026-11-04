import { Request, Response, NextFunction } from 'express';
import { verificarToken, PayloadToken } from '../config/jwt.js';

declare global {
  namespace Express {
    interface Request {
      usuario?: PayloadToken;
    }
  }
}

export function autenticar(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;


  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ erro: 'Token não fornecido' });
    return;
  }

  const token = header.substring(7);

  try {
    const payload = verificarToken(token);
    req.usuario = payload;  
    next();
  } catch {
    res.status(401).json({ erro: 'Token inválido ou expirado' });
  }
}