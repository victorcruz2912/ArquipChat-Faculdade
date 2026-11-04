import { prisma } from '../../backend/config/prisma.js';
import bcrypt from 'bcryptjs';

async function main() {
  const senhaPadrao = await bcrypt.hash('teste1234', 10);

  // Geração do admin inicial (senha via ADMIN_SENHA no ambiente; fallback só em DEV)
  const emailAdmin = process.env.ADMIN_EMAIL ?? 'admin@arquipchat.local';
  const senhaAdminPlana = process.env.ADMIN_SENHA;

  if (!senhaAdminPlana) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'ADMIN_SENHA não definida — recusando criar admin com senha padrão em produção.'
      );
    }

    console.warn(
      '⚠️  ADMIN_SENHA não definida. Usando senha de DEV (admin123). NUNCA use em produção.'
    );
  }

  const senhaAdminHash = await bcrypt.hash(
    senhaAdminPlana ?? 'admin123',
    10
  );

  await prisma.usuario.upsert({
    where: { email: emailAdmin },
    update: {},
    create: {
      nome: 'Administrador',
      email: emailAdmin,
      senha: senhaAdminHash,
      nivel: 'admin',
      emailVerificadoEm: new Date(),
    },
  });

  console.log(`Admin garantido: ${emailAdmin}`);

  // Geração dos núcleos base
  const nucleos = [
    {
      nome: 'Núcleo de Preservação Digital',
      sigla: 'NUPRES',
      email: 'nupres@orgao.gov.br',
    },
    {
      nome: 'Núcleo de Sistemas e Tecnologia',
      sigla: 'NUSIST',
      email: 'nusist@orgao.gov.br',
    },
    {
      nome: 'Núcleo de Documentos Publicados',
      sigla: 'NUPUBLI',
      email: 'nupubli@orgao.gov.br',
    },
  ];

  for (const n of nucleos) {
    await prisma.nucleo.upsert({
      where: { sigla: n.sigla },
      update: {},
      create: n,
    });
  }

  console.log(`${nucleos.length} núcleos garantidos.`);

  // Geração dos assuntos
  // Cada assunto carrega núcleo-destino, prioridade e sistema externo opcional.
  const nusist = await prisma.nucleo.findUnique({
    where: { sigla: 'NUSIST' },
  });

  const nupubli = await prisma.nucleo.findUnique({
    where: { sigla: 'NUPUBLI' },
  });

  const nupres = await prisma.nucleo.findUnique({
    where: { sigla: 'NUPRES' },
  });

  const assuntos = [
    {
      nome: 'Problema de acesso ao sistema',
      nucleoId: nusist?.id ?? null,
      prioridadePadrao: 'alta',
      sistemaExterno: null,
    },
    {
      nome: 'Consulta a documento arquivado',
      nucleoId: nupubli?.id ?? null,
      prioridadePadrao: 'media',
      sistemaExterno: null,
    },
    {
      nome: 'Dúvida sobre pesquisa/processo',
      nucleoId: nupres?.id ?? null,
      prioridadePadrao: 'baixa',
      sistemaExterno: null,
    },
    {
      nome: 'Cancelamento de documento',
      nucleoId: nupubli?.id ?? null,
      prioridadePadrao: 'baixa',
      sistemaExterno: null,
    },
    {
      nome: 'Inclusão de cargo no SEI',
      nucleoId: nusist?.id ?? null,
      prioridadePadrao: 'baixa',
      sistemaExterno: 'SEI',
    },
    {
      nome: 'Outros assuntos',
      nucleoId: null,
      prioridadePadrao: 'media',
      sistemaExterno: null,
    },
  ];

  for (const a of assuntos) {
    await prisma.assunto.upsert({
      where: { nome: a.nome },

      // O update também sincroniza sistemaExterno em bancos já seedados.
      update: {
        nucleoId: a.nucleoId,
        prioridadePadrao: a.prioridadePadrao as any,
        sistemaExterno: a.sistemaExterno as any,
      },

      create: {
        nome: a.nome,
        nucleoId: a.nucleoId,
        prioridadePadrao: a.prioridadePadrao as any,
        sistemaExterno: a.sistemaExterno as any,
      },
    });
  }

  console.log(`${assuntos.length} assuntos garantidos.`);

  // Geração dos cidadãos de teste (nivel usuario)
  const cidadaos = [
    {
      nome: 'Alexandre Farias',
      email: 'alezinho.backend@exemplo.com',
      afiliacao: 'SEGES',
    },
    {
      nome: 'Gustavo Giavera',
      email: 'giavera.gu@sms.exemplo.com',
      afiliacao: 'SMS',
    },
    {
      nome: 'Victor Cruz',
      email: 'vic.cruz@exemplo.com',
      afiliacao: null,
    },
  ];

  const idCidadao: Record<string, number> = {};

  for (const c of cidadaos) {
    const u = await prisma.usuario.upsert({
      where: { email: c.email },
      update: {},
      create: {
        nome: c.nome,
        email: c.email,
        senha: senhaPadrao,
        afiliacao: c.afiliacao,
        nivel: 'usuario',
        emailVerificadoEm: new Date(),
      },
    });

    idCidadao[c.email] = u.id;
  }

  console.log(`${cidadaos.length} cidadãos garantidos.`);

  // Geração dos servidores de teste (usuario nivel servidor + perfil + vínculo ao núcleo)
  const servidoresSeed = [
    {
      nome: 'Robson Santos',
      email: 'robson.santos@arquip.exemplo.com',
      cargo: 'Analista de Informática',
      matricula: 'RF001',
      nucleo: 'NUSIST',
      papel: 'titular',
    },
    {
      nome: 'Ângelo Silva',
      email: 'angelo.silva@arquip.exemplo.com',
      cargo: 'Assistente de Publicações',
      matricula: 'RF002',
      nucleo: 'NUPUBLI',
      papel: 'titular',
    },
    {
      nome: 'Dárcio Gomes',
      email: 'darcio.gomes@arquip.exemplo.com',
      cargo: 'Coordenador Geral',
      matricula: 'RF003',
      nucleo: 'NUPRES',
      papel: 'atendente',
    },
    {
      nome: 'Guilherme Machado',
      email: 'gui.machado@arquip.exemplo.com',
      cargo: 'Assistente de Analista de Informática',
      matricula: 'RF006',
      nucleo: 'NUSIST',
      papel: 'atendente',
    },
  ];

  const idServidor: Record<string, number> = {};

  for (const s of servidoresSeed) {
    const u = await prisma.usuario.upsert({
      where: { email: s.email },
      update: {},
      create: {
        nome: s.nome,
        email: s.email,
        senha: senhaPadrao,
        nivel: 'servidor',
        emailVerificadoEm: new Date(),
      },
    });

    const servidor = await prisma.servidor.upsert({
      where: { usuarioId: u.id },
      update: {},
      create: {
        usuarioId: u.id,
        cargo: s.cargo,
        matricula: s.matricula,
        disponibilidade: 'disponivel' as any,
      },
    });

    idServidor[s.email] = servidor.id;

    const nucleo = await prisma.nucleo.findUnique({
      where: { sigla: s.nucleo },
    });

    if (nucleo) {
      await prisma.nucleoServidor.upsert({
        where: {
          nucleoId_servidorId: {
            nucleoId: nucleo.id,
            servidorId: servidor.id,
          },
        },
        update: {},
        create: {
          nucleoId: nucleo.id,
          servidorId: servidor.id,
          papel: s.papel as any,
        },
      });
    }
  }

  console.log(`${servidoresSeed.length} servidores garantidos.`);

  // Geração dos tickets de teste
  const ticketsSeed = [
    {
      titulo: 'Pedido de certidão de tempo de serviço',
      assunto: 'Outros assuntos',
      dono: 'alezinho.backend@exemplo.com',
      status: 'em_analise',
      servidor: null,
      numeroExterno: null,
    },
    {
      titulo: 'Não consigo acessar o SEI',
      assunto: 'Problema de acesso ao sistema',
      dono: 'giavera.gu@sms.exemplo.com',
      status: 'aberto',
      servidor: null,
      numeroExterno: null,
    },
    {
      titulo: 'Consulta a documento de 1998',
      assunto: 'Consulta a documento arquivado',
      dono: 'vic.cruz@exemplo.com',
      status: 'em_atendimento',
      servidor: 'angelo.silva@arquip.exemplo.com',
      numeroExterno: null,
    },
    {
      titulo: 'Dúvida sobre pesquisa histórica',
      assunto: 'Dúvida sobre pesquisa/processo',
      dono: 'alezinho.backend@exemplo.com',
      status: 'respondido',
      servidor: 'darcio.gomes@arquip.exemplo.com',
      numeroExterno: null,
    },
    {
      titulo: 'Inclusão de cargo de Assessor I',
      assunto: 'Inclusão de cargo no SEI',
      dono: 'giavera.gu@sms.exemplo.com',
      status: 'encerrado',
      servidor: 'robson.santos@arquip.exemplo.com',
      numeroExterno: '6013.2026/0001234-5',
    },
  ];

  for (const t of ticketsSeed) {
    const donoId = idCidadao[t.dono];

    const assunto = await prisma.assunto.findUnique({
      where: { nome: t.assunto },
    });

    if (!donoId || !assunto) {
      continue;
    }

    // Reutiliza o ticket se a seed já tiver sido executada.
    let ticket = await prisma.ticket.findFirst({
      where: {
        titulo: t.titulo,
        usuarioId: donoId,
      },
    });

    if (!ticket) {
      const servidorId = t.servidor
        ? idServidor[t.servidor] ?? null
        : null;

      ticket = await prisma.ticket.create({
        data: {
          titulo: t.titulo,
          descricao: 'Chamado de teste gerado pela seed.',
          usuarioId: donoId,
          assuntoId: assunto.id,
          nucleoId: assunto.nucleoId,
          prioridade: assunto.prioridadePadrao,
          status: t.status as any,
          servidorId,

          ...(t.status === 'encerrado'
            ? {
                encerradoEm: new Date(),
                encerradoPor: 'servidor' as any,
              }
            : {}),
        },
      });
    }

    // Garante uma referência externa de exemplo sem duplicá-la em reruns da seed.
    if (assunto.sistemaExterno && t.numeroExterno) {
      const referenciaExistente =
        await prisma.referenciaExterna.findFirst({
          where: {
            ticketId: ticket.id,
            sistemaExterno: assunto.sistemaExterno,
            numeroExterno: t.numeroExterno,
          },
        });

      if (!referenciaExistente) {
        await prisma.referenciaExterna.create({
          data: {
            ticketId: ticket.id,
            sistemaExterno: assunto.sistemaExterno,
            numeroExterno: t.numeroExterno,
          },
        });
      }
    }
  }

  console.log(`${ticketsSeed.length} tickets de teste garantidos.`);
}

main()
  .then(() => console.log('Seed concluída.'))
  .catch((err) => {
    console.error('Erro na seed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
