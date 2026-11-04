import jwt from 'jsonwebtoken';

const EXPIRACAO_ACESSO = '360m'; // token curto (padrão de segurança)

export interface PayloadToken {
  sub: number;    // id do usuário (subject)
  nivel: string;  // usuario | servidor | admin
}

// isola a leitura do segredo — garante o tipo string
function obterSegredo(): string {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error('JWT_SECRET não definido no .env');
  return s;
}

export function gerarTokenAcesso(payload: PayloadToken): string {
  return jwt.sign(payload, obterSegredo(), { expiresIn: EXPIRACAO_ACESSO });
}

export function verificarToken(token: string): PayloadToken {
  return jwt.verify(token, obterSegredo()) as unknown as PayloadToken;
}