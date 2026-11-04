import {
  Request,
  Response,
  NextFunction,
} from 'express';

import {
  chefiaAtivaDoUsuario,
} from '../services/ChefeDeNucleo.js';

/**
 * Middleware central de autorização de chefia.
 *
 * Este é o ÚNICO arquivo de middleware de chefe.
 *
 * Ele exporta duas políticas:
 *
 * 1. ChefeOuAdmin
 *    - admin;
 *    - OU servidor que exerça chefia ativa em pelo menos um núcleo.
 *
 * 2. ChefeDeNucleo
 *    - admin;
 *    - OU servidor que exerça chefia ativa no núcleo alvo.
 *
 * A regra titular/suplente/afastamento NÃO vive aqui.
 * Ela permanece centralizada no service ChefeDeNucleo.ts.
 */


/**
 * Admin OU servidor que exerça alguma chefia ativa.
 *
 * Uso atual:
 * - criar núcleo;
 * - atualizar núcleo;
 * - desativar núcleo;
 * - reativar núcleo.
 *
 * Política institucional atual:
 * uma chefia ativa pode administrar o cadastro estrutural
 * dos núcleos, não apenas o seu próprio.
 */
export async function ChefeOuAdmin(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.usuario) {
    res.status(401).json({
      erro:
        'Não autenticado',
    });

    return;
  }

  if (
    req.usuario.nivel ===
    'admin'
  ) {
    next();
    return;
  }

  if (
    req.usuario.nivel !==
    'servidor'
  ) {
    res.status(403).json({
      erro:
        'Acesso negado',
    });

    return;
  }

  try {
    const {
      nucleoIds,
    } =
      await chefiaAtivaDoUsuario(
        req.usuario.sub
      );

    if (
      nucleoIds.length === 0
    ) {
      res.status(403).json({
        erro:
          'Apenas uma chefia ativa ou um administrador pode realizar esta operação.',
      });

      return;
    }

    next();

  } catch (erro) {
    console.error(
      'Erro ao verificar chefia:',
      erro
    );

    res.status(500).json({
      erro:
        'Erro ao verificar permissão de chefia',
    });
  }
}


/**
 * Admin OU chefe ATIVO do núcleo alvo.
 *
 * Aceita os dois padrões de parâmetro usados no projeto:
 *
 * /:nucleoId/servidores/...
 * /:id
 *
 * Uso:
 * - vincular servidor;
 * - alterar papel;
 * - desvincular servidor;
 * - demais operações próprias da equipe daquele núcleo.
 */
export async function ChefeDeNucleo(
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (!req.usuario) {
    res.status(401).json({
      erro:
        'Não autenticado',
    });

    return;
  }

  if (
    req.usuario.nivel ===
    'admin'
  ) {
    next();
    return;
  }

  if (
    req.usuario.nivel !==
    'servidor'
  ) {
    res.status(403).json({
      erro:
        'Acesso negado',
    });

    return;
  }

  const nucleoId =
    Number(
      req.params.nucleoId ??
      req.params.id
    );

  if (
    !Number.isInteger(
      nucleoId
    ) ||
    nucleoId <= 0
  ) {
    res.status(400).json({
      erro:
        'nucleoId inválido',
    });

    return;
  }

  try {
    const {
      servidorId,
      nucleoIds,
    } =
      await chefiaAtivaDoUsuario(
        req.usuario.sub
      );

    if (!servidorId) {
      res.status(403).json({
        erro:
          'Você não possui chefia ativa.',
      });

      return;
    }

    const permitido =
      nucleoIds.includes(
        nucleoId
      );

    if (!permitido) {
      res.status(403).json({
        erro:
          'Apenas a chefia ativa deste núcleo ou um administrador pode realizar esta operação.',
      });

      return;
    }

    next();

  } catch (erro) {
    console.error(
      'Erro ao verificar chefia do núcleo:',
      erro
    );

    res.status(500).json({
      erro:
        'Erro ao verificar permissão de chefia',
    });
  }
}
