import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export * from "./generated/prisma/client";

function criarCliente() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não definida. Copie .env.example para .env e preencha.");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// Em desenvolvimento o Next recarrega módulos a cada mudança. Guardar o cliente
// no globalThis evita abrir uma conexão nova a cada recarga.
const globalParaPrisma = globalThis as unknown as { prisma?: ReturnType<typeof criarCliente> };

export const prisma = globalParaPrisma.prisma ?? criarCliente();

if (process.env.NODE_ENV !== "production") {
  globalParaPrisma.prisma = prisma;
}
