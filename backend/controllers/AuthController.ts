import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { gerarTokenAcesso } from '../config/jwt.js';

export async function cadastrar(req: Request, res: Response) {
    const { nome, email, senha, afiliacao } = req.body;
  
    const senhaHash = await bcrypt.hash(senha, 10);
  
    try {
      const usuario = await prisma.usuario.create({
        data: {
          nome,
          email,
          senha: senhaHash,
          afiliacao: afiliacao ?? null,
          nivel: 'usuario',
        },
        select: {
          id: true,
          nome: true,
          email: true,
          nivel: true,
          afiliacao: true,
        },
      });
  
      // auto-login: já devolve um token pra pessoa entrar direto após cadastrar
      const token = gerarTokenAcesso({ sub: usuario.id, nivel: usuario.nivel });
  
      res.status(201).json({ token, usuario });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        res.status(409).json({ erro: 'Este e-mail já está cadastrado' });
        return;
      }
      console.error(err);
      res.status(500).json({ erro: 'Erro ao cadastrar' });
    }
  }

export async function login(req: Request, res: Response) {
  const { email, senha } = req.body;

  const usuario = await prisma.usuario.findUnique({ where: { email } });

  if (!usuario) {
    res.status(401).json({ erro: 'Credenciais inválidas' });
    return;
  }

  const senhaConfere = await bcrypt.compare(senha, usuario.senha);
  if (!senhaConfere) {
    res.status(401).json({ erro: 'Credenciais inválidas' });
    return;
  }

  if (usuario.statusConta === 'bloqueada') {
    res.status(403).json({ erro: 'Conta bloqueada. Procure o administrador.' });
    return;
  }

  // Emite o crachá após validação
  const token = gerarTokenAcesso({ sub: usuario.id, nivel: usuario.nivel });

  res.json({
    token,
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, nivel: usuario.nivel },
  });
}