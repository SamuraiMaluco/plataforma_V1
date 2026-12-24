import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export {
  conferirTokenConta,
  confirmarTrocaDeEmail,
  criarTokenConta,
  type FalhaToken,
  redefinirSenhaComToken,
  trocarSenhaDaConta,
  VALIDADE_REDEFINICAO_MS,
  VALIDADE_TROCA_EMAIL_MS,
} from "./conta";
export * from "./generated/prisma/client";
export { codigoAutomatico, importarQuestoes, type RelatorioImportacao, type ResultadoItem } from "./importar";
export { registrarAcao } from "./limite";
export {
  type AmbientePagamento,
  assinaturaMercadoPagoValida,
  concluirNotificacao,
  type Decisao,
  decidirPagamento,
  liberarTarefa,
  type PagamentoMercadoPago,
  registrarNotificacao,
  registrarOcorrencia,
  resolverOcorrencia,
  travarTarefa,
} from "./pagamento";
export {
  assinarValor,
  assinarVinculo,
  type ConfigIp,
  cifrar,
  conferirVinculo,
  configIp,
  decifrar,
  gerarToken,
  hashToken,
  hmacSeguranca,
  ipDoCliente,
  lerValorAssinado,
  normalizarEmail,
  normalizarIp,
  parPkce,
  registrarTentativa,
  resumirNavegador,
  segredoSeguranca,
  zerarTentativas,
} from "./seguranca";
export {
  cancelarPedido,
  concederCurso,
  confirmarPedido,
  criarPedido,
  estornarPedido,
  matriculaValida,
  type ResultadoPedido,
  somarMeses,
} from "./venda";

function criarCliente() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL não definida. Copie .env.example para .env e preencha.");
  }
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      // Conexões por servidor. Com N servidores, N x DB_POOL_MAX precisa caber
      // no limite do Postgres (Railway: ~100). Sem a variável, 10.
      max: Number(process.env.DB_POOL_MAX) || 10,
      // Não segura conexão parada nem espera para sempre por uma livre.
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    }),
  });
}

// Em desenvolvimento o Next recarrega módulos a cada mudança. Guardar o cliente
// no globalThis evita abrir uma conexão nova a cada recarga.
const globalParaPrisma = globalThis as unknown as { prisma?: ReturnType<typeof criarCliente> };

export const prisma = globalParaPrisma.prisma ?? criarCliente();

if (process.env.NODE_ENV !== "production") {
  globalParaPrisma.prisma = prisma;
}

export {
  criarPrevia,
  HISTORICO_MAXIMO,
  historicoDaPagina,
  lerPrevia,
  PAGINAS_SITE,
  type PaginaSite,
  publicarRascunho,
  type ResultadoPublicacao,
  type ResultadoRascunho,
  rascunhoDaPagina,
  restaurarVersao,
  salvarRascunho,
  versaoPublicada,
} from "./site";
