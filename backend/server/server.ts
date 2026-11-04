import { BASE_PATH, HOST, PORT } from '../config/ambiente.js';

import { createServer } from "http";
import os from "os";

import app from "./app.js";
import { prisma } from "../config/prisma.js";
import { configurarSocket } from "../sockets/SocketServer.js";


const httpServer = createServer(app); 
configurarSocket(httpServer);         

httpServer.listen(PORT, HOST, async () => {
  const caminhoAplicacao = BASE_PATH || '/';

  console.log(`\n🚀 Servidor rodando na porta ${PORT}`);
  console.log(`   Local:   http://localhost:${PORT}${caminhoAplicacao}`);

  const ip = descobrirIpLocal();
  if (ip) {
    console.log(`   Rede:    http://${ip}:${PORT}${caminhoAplicacao}  ← acesso direto`);
  }

  try {
    const totalNucleos = await prisma.nucleo.count();
    console.log(`\n✅ Conectado ao banco — núcleos cadastrados: ${totalNucleos}`);
  } catch (err) {
    console.error("\n❌ Falha ao conectar no banco:", err);
  }
});
// Encerramento gracioso: fecha o banco e o servidor ao receber Ctrl+C / kill
async function encerrar(sinal: string) {
  console.log(`\n${sinal} recebido — encerrando...`);
  httpServer.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => encerrar("SIGINT"));
process.on("SIGTERM", () => encerrar("SIGTERM"));
function descobrirIpLocal(): string | null {
  const interfaces = os.networkInterfaces();
  for (const nome of Object.keys(interfaces)) {
    for (const iface of interfaces[nome] ?? []) {
      if (iface.family === "IPv4" && !iface.internal) return iface.address;
    }
  }
  return null;
}