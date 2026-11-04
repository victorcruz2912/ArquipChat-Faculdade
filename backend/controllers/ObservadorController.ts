import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { permissoesDoTicket } from '../services/Permissoes.js';
import { tiposNotificacao } from '../services/Notificacoes.js';
import { emitirNotificacaoNova } from '../sockets/SocketNotificacao.js';
import { emitirNotificacoesInvalidadas } from '../sockets/SocketNotificacao.js';

function inteiroPositivo(valor: unknown): number | null {
  const n = Number(valor);
  return typeof valor === 'string' && /^\d+$/.test(valor) && Number.isSafeInteger(n) && n > 0 ? n : null;
}
function ticketIdDaRota(req: Request, res: Response): number | null {
  const id = inteiroPositivo(req.params.ticketId);
  if (!id) res.status(400).json({ erro: 'ticketId inválido' });
  return id;
}
async function autorizacao(ticketId: number, req: Request, res: Response) {
  const perm = await permissoesDoTicket(req.usuario!, ticketId);
  if (!perm) { res.status(404).json({ erro: 'Ticket não encontrado' }); return null; }
  return perm;
}
const usuarioMinimo = { id: true, nome: true, nivel: true } as const;
async function usuarioAtivo(usuarioId: number): Promise<boolean> {
  const usuario = await prisma.usuario.findFirst({
    where: { id: usuarioId, statusConta: 'ativa' }, select: { id: true },
  });
  return !!usuario;
}

// Busca limitada, sem e-mail, CPF ou exposição do diretório completo.
export async function listarCandidatosObservador(req: Request, res: Response) {
  const ticketId = ticketIdDaRota(req, res); if (!ticketId) return;
  const perm = await autorizacao(ticketId, req, res); if (!perm) return;
  if (!perm.podeGerenciarObservadores || !(await usuarioAtivo(req.usuario!.sub))) {
    res.status(403).json({ erro: 'Sem permissão para convidar' }); return;
  }
  const nome = req.query.nome;
  if (typeof nome !== 'string' || nome.trim().length < 3 || nome.length > 100) {
    res.status(400).json({ erro: 'Pesquise pelo menos 3 caracteres do nome.' }); return;
  }
  const candidatos = await prisma.usuario.findMany({
    where: {
      statusConta: 'ativa', nome: { contains: nome.trim(), mode: 'insensitive' },
      id: { not: req.usuario!.sub }
    },
    select: usuarioMinimo, orderBy: { nome: 'asc' }, take: 12,
  });
  res.json(candidatos);
}

// Criar convite não dá acesso; só o aceite muda o status para aceito.
export async function convidarObservador(req: Request, res: Response) {
  const ticketId = ticketIdDaRota(req, res); if (!ticketId) return;
  const perm = await autorizacao(ticketId, req, res); if (!perm) return;
  if (!perm.podeGerenciarObservadores || !(await usuarioAtivo(req.usuario!.sub))) {
    res.status(403).json({ erro: 'Sem permissão para convidar' }); return;
  }
  const usuarioId: number = req.body.usuarioId;
  if (usuarioId === req.usuario!.sub) { res.status(409).json({ erro: 'Não é possível convidar a si mesmo' }); return; }
  const destinatario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true, statusConta: true } });
  if (!destinatario) { res.status(404).json({ erro: 'Usuário não encontrado' }); return; }
  if (destinatario.statusConta !== 'ativa') { res.status(422).json({ erro: 'Conta indisponível para convites' }); return; }
  try {
    const convite = await prisma.$transaction(async (tx) => {
      // Serializa convite com transições do ticket que também bloqueiem sua linha.
      const tickets = await tx.$queryRaw<Array<{ usuarioId: number; servidorUsuarioId: number | null; status: string }>>`
        SELECT t."usuarioId", s."usuarioId" AS "servidorUsuarioId", t."status"
        FROM "tickets" t LEFT JOIN "servidores" s ON s."id" = t."servidorId"
        WHERE t."id" = ${ticketId} FOR UPDATE OF t`;
      const atual = tickets[0];
      if (!atual || ['encerrado', 'cancelado'].includes(atual.status) ||
        (atual.usuarioId !== req.usuario!.sub && atual.servidorUsuarioId !== req.usuario!.sub)) {
        return { resultado: 'negado' as const };
      }
      if (atual.servidorUsuarioId === req.usuario!.sub && atual.usuarioId !== req.usuario!.sub) {
        const servidor = await tx.servidor.findFirst({ where: { usuarioId: req.usuario!.sub, ativo: true }, select: { id: true } });
        if (!servidor) return { resultado: 'negado' as const };
      }
      const remetenteAtivo = await tx.usuario.findFirst({
        where: { id: req.usuario!.sub, statusConta: 'ativa' }, select: { id: true },
      });
      if (!remetenteAtivo) return { resultado: 'negado' as const };
      const anterior = await tx.ticketObservador.findUnique({ where: { ticketId_usuarioId: { ticketId, usuarioId } } });
      if (anterior?.status === 'aceito' || (anterior?.status === 'pendente' && anterior.convidadoPorId != null)) {
        return { resultado: 'duplicado' as const };
      }
      if (anterior?.status === 'recusado' &&
        Date.now() - anterior.criadoEm.getTime() < 24 * 60 * 60 * 1000) {
        return { resultado: 'intervalo' as const };
      }
      const dados = { status: 'pendente' as const, respondidoEm: null, convidadoPorId: req.usuario!.sub, criadoEm: new Date() };
      const registro = anterior
        ? await tx.ticketObservador.update({ where: { id: anterior.id }, data: dados })
        : await tx.ticketObservador.create({ data: { ticketId, usuarioId, ...dados } });
      const notificacao = await tx.notificacao.create({
        data: {
          usuarioId, ticketId, tipo: tiposNotificacao.conviteObservador,
          titulo: 'Convite para observar atendimento',
          conteudo: `Você recebeu um convite para acompanhar o atendimento #${ticketId}. Aceite ou recuse para obter acesso.`,
        }
      });
      return { resultado: 'ok' as const, registro, notificacao };
    });
    if (convite.resultado === 'intervalo') {
      res.status(429).json({ erro: 'Aguarde 24 horas antes de enviar outro convite.' }); return;
    }
    if (convite.resultado === 'negado') { res.status(409).json({ erro: 'O ticket não permite novos convites neste momento.' }); return; }
    if (convite.resultado === 'duplicado') { res.status(409).json({ erro: 'Convite pendente ou observador já aceito.' }); return; }
    // Persistido junto com o convite; Socket nunca expõe o título antes do aceite.
    emitirNotificacaoNova(convite.notificacao);
    res.status(201).json({ id: convite.registro.id, status: convite.registro.status, usuarioId });
  } catch (erro) {
    console.error('Erro ao convidar observador:', erro);
    res.status(500).json({ erro: 'Não foi possível enviar o convite' });
  }
}

export async function responderConviteObservador(req: Request, res: Response) {
  const ticketId = ticketIdDaRota(req, res); if (!ticketId) return;
  const resposta = req.body?.resposta;
  if (resposta !== 'aceitar' && resposta !== 'recusar') { res.status(400).json({ erro: 'resposta deve ser aceitar ou recusar' }); return; }
  const usuarioId = req.usuario!.sub;
  const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { statusConta: true } });
  if (usuario?.statusConta !== 'ativa') { res.status(403).json({ erro: 'Conta indisponível' }); return; }
  const convite = await prisma.$transaction(async (tx) => {
    const tickets = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT "status" FROM "tickets" WHERE "id" = ${ticketId} FOR UPDATE`;
    if (!tickets[0] || ['encerrado', 'cancelado'].includes(tickets[0].status)) {
      return { count: 0 };
    }
    return tx.ticketObservador.updateMany({
      where: { ticketId, usuarioId, status: 'pendente', convidadoPorId: { not: null } },
      data: { status: resposta === 'aceitar' ? 'aceito' : 'recusado', respondidoEm: new Date() },
    });
  });
  if (convite.count !== 1) { res.status(409).json({ erro: 'Não existe convite pendente para este atendimento' }); return; }
  const ativas = await prisma.notificacao.findMany({
    where: {
      ticketId, usuarioId, tipo: tiposNotificacao.conviteObservador,
      OR: [{ expiraEm: null }, { expiraEm: { gt: new Date() } }]
    }, select: { id: true }
  });
  if (ativas.length) {
    await prisma.notificacao.updateMany({ where: { id: { in: ativas.map(n => n.id) } }, data: { expiraEm: new Date(), lidaEm: new Date() } });
    emitirNotificacoesInvalidadas(usuarioId, ativas.map(n => n.id), resposta === 'aceitar' ? 'aceita' : 'recusada');
  }
  res.json({ status: resposta === 'aceitar' ? 'aceito' : 'recusado', ticketId });
}

export async function listarObservadores(req: Request, res: Response) {
  const ticketId = ticketIdDaRota(req, res); if (!ticketId) return;
  const perm = await autorizacao(ticketId, req, res); if (!perm) return;
  if (!perm.podeVer) { res.status(403).json({ erro: 'Você não tem acesso a este ticket' }); return; }
  const observadores = await prisma.ticketObservador.findMany({
    where: { ticketId, ...(perm.podeGerenciarObservadores ? {} : { status: 'aceito' as const }) },
    select: {
      id: true, usuarioId: true, status: true, criadoEm: true, respondidoEm: true,
      usuario: { select: usuarioMinimo }
    }, orderBy: { criadoEm: 'asc' },
  });
  res.json(observadores);
}

export async function removerObservador(req: Request, res: Response) {
  const ticketId = ticketIdDaRota(req, res);
  const usuarioId = inteiroPositivo(req.params.usuarioId);
  if (!ticketId) return;
  if (!usuarioId) { res.status(400).json({ erro: 'usuarioId inválido' }); return; }
  const perm = await autorizacao(ticketId, req, res); if (!perm) return;
  if (!perm.podeGerenciarObservadores && usuarioId !== req.usuario!.sub) {
    res.status(403).json({ erro: 'Sem permissão para remover este observador' }); return;
  }
  const removido = await prisma.ticketObservador.deleteMany({ where: { ticketId, usuarioId } });
  if (!removido.count) { res.status(404).json({ erro: 'Observador não encontrado' }); return; }
  // Convites e alertas deixam de ser acionáveis após a retirada.
  const antigas = await prisma.notificacao.findMany({
    where: {
      ticketId, usuarioId,
      tipo: { in: [tiposNotificacao.conviteObservador, tiposNotificacao.observadorAtualizacao] },
      OR: [{ expiraEm: null }, { expiraEm: { gt: new Date() } }]
    },
    select: { id: true },
  });
  if (antigas.length) {
    await prisma.notificacao.updateMany({
      where: { id: { in: antigas.map(item => item.id) } },
      data: { expiraEm: new Date() },
    });
    emitirNotificacoesInvalidadas(usuarioId, antigas.map(item => item.id), 'encerrada');
  }
  res.status(204).send();
}
