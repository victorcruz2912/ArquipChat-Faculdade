import { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import bcrypt from 'bcryptjs';

// Lista usuários (opcionalmente ?nivel=admin|servidor|usuario), sem a senha
const NIVEIS = ['usuario', 'servidor', 'admin'] as const;

export async function listarUsuarios(req: Request, res: Response) {
  const nivelParam = req.query.nivel;
  const nivel = typeof nivelParam === 'string'
    ? NIVEIS.find((n) => n === nivelParam)
    : undefined;

  // Ausente = sem filtro; informado mas inválido/repetido = requisição inválida.
  if (nivelParam !== undefined && !nivel) {
    res.status(400).json({ erro: 'nivel inválido: use usuario, servidor ou admin' });
    return;
  }

  const where = nivel ? { nivel } : undefined;

  const usuarios = await prisma.usuario.findMany({
    where,
    omit: { senha: true },
    orderBy: { nome: 'asc' },
  });
  res.json(usuarios);
}

// Busca um usuário pelo id (sem a senha)
export async function buscarUsuario(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) { res.status(400).json({ erro: 'id inválido' }); return; }

  const usuario = await prisma.usuario.findUnique({ where: { id }, omit: { senha: true } });
  if (!usuario) { res.status(404).json({ erro: 'Usuário não encontrado' }); return; }
  res.json(usuario);
}

// Cria um ADMINISTRADOR (nível admin, senha em hash, já verificado)
export async function criarAdmin(req: Request, res: Response) {
  const { nome, email, senha, afiliacao } = req.body;
  const senhaHash = await bcrypt.hash(senha, 10);

  try {
    const admin = await prisma.usuario.create({
      data: {
        nome,
        email,
        senha: senhaHash,
        nivel: 'admin',
        afiliacao,
        emailVerificadoEm: new Date(),
      },
      omit: { senha: true },
    });
    res.status(201).json(admin);
  } catch (err: any) {
    if (err?.code === 'P2002') { res.status(409).json({ erro: 'email já cadastrado' }); return; }
    console.error(err);
    res.status(500).json({ erro: 'Erro ao criar administrador' });
  }
}

// Atualiza dados de identidade (nome, email, afiliacao)
export async function atualizarUsuario(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) { res.status(400).json({ erro: 'id inválido' }); return; }

  const { nome, email, afiliacao } = req.body;

  try {
    const usuario = await prisma.usuario.update({
      where: { id },
      data: { nome, email, afiliacao },
      omit: { senha: true },
    });
    res.json(usuario);
  } catch (err: any) {
    if (err?.code === 'P2025') { res.status(404).json({ erro: 'Usuário não encontrado' }); return; }
    if (err?.code === 'P2002') { res.status(409).json({ erro: 'email já cadastrado' }); return; }
    console.error(err);
    res.status(500).json({ erro: 'Erro ao atualizar usuário' });
  }
}

// "Delete" = bloquear o login (statusConta = bloqueada)

export async function bloquearUsuario(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) { res.status(400).json({ erro: 'id inválido' }); return; }

  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario) { res.status(404).json({ erro: 'Usuário não encontrado' }); return; }
  if (usuario.statusConta === 'bloqueada') { res.status(409).json({ erro: 'Usuário já está bloqueado' }); return; }

  const bloqueado = await prisma.usuario.update({
    where: { id },
    data: { statusConta: 'bloqueada' },
    omit: { senha: true },
  });
  res.json(bloqueado);
}

// Desbloquear o login (statusConta = ativa)

export async function desbloquearUsuario(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (Number.isNaN(id)) { res.status(400).json({ erro: 'id inválido' }); return; }

  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario) { res.status(404).json({ erro: 'Usuário não encontrado' }); return; }
  if (usuario.statusConta === 'ativa') { res.status(409).json({ erro: 'Usuário já está ativo' }); return; }

  const desbloqueado = await prisma.usuario.update({
    where: { id },
    data: { statusConta: 'ativa' },
    omit: { senha: true },
  });
  res.json(desbloqueado);
}