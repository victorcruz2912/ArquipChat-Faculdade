import { prisma } from '../config/prisma.js';


export async function obterServidorOperacional(
  usuarioId: number
) {
  const servidor =
    await prisma.servidor.findUnique({
      where: {
        usuarioId,
      },
    });

  if (
    !servidor ||
    !servidor.ativo
  ) {
    return null;
  }

  return servidor;
}