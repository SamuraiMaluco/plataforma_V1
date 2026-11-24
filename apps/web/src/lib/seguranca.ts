import "server-only";
import {
  configIp,
  hmacSeguranca,
  ipDoCliente,
  normalizarEmail,
  prisma,
  registrarTentativa,
  resumirNavegador,
  segredoSeguranca,
  type TipoEventoSeguranca,
  zerarTentativas,
} from "@app/db";

// Limite de tentativas das operações sensíveis (login, cadastro, senha, e-mail).
// Conferido no servidor; a tela só mostra a mensagem. Chaves em HMAC: o banco
// não guarda IP nem e-mail.

const MIN = 60_000;
const HORA = 60 * MIN;

type Limite = { max: number; janelaMs: number };
type Regra = { ip?: Limite; ipEmail?: Limite; conta?: Limite };

export const REGRAS = {
  LOGIN: { ip: { max: 30, janelaMs: 15 * MIN }, ipEmail: { max: 8, janelaMs: 15 * MIN } },
  CADASTRO: { ip: { max: 12, janelaMs: HORA }, ipEmail: { max: 4, janelaMs: HORA } },
  RESET_SENHA: { ip: { max: 10, janelaMs: HORA }, ipEmail: { max: 4, janelaMs: HORA } },
  // Escolher a nova senha pelo link (tentar tokens).
  NOVA_SENHA: { ip: { max: 20, janelaMs: 15 * MIN } },
  REENVIO_CONFIRMACAO: { ip: { max: 10, janelaMs: HORA }, ipEmail: { max: 4, janelaMs: HORA } },
  CONFIRMAR_EMAIL: { ip: { max: 30, janelaMs: 15 * MIN } },
  OAUTH_LOGIN: { ip: { max: 30, janelaMs: 15 * MIN } },
  OAUTH_VINCULO: { ip: { max: 15, janelaMs: 15 * MIN }, conta: { max: 5, janelaMs: 15 * MIN } },
  // Operações de quem já está logado: limite por conta e por IP.
  TROCA_SENHA: { ip: { max: 20, janelaMs: 15 * MIN }, conta: { max: 5, janelaMs: 15 * MIN } },
  TROCA_EMAIL: { ip: { max: 10, janelaMs: HORA }, conta: { max: 3, janelaMs: HORA } },
  // Notificações do Mercado Pago (vêm dos servidores deles): limite alto, só contra inundação.
  WEBHOOK_PAGAMENTO: { ip: { max: 600, janelaMs: 15 * MIN } },
  // Abrir o checkout e conferir pagamento na volta (cada um consulta a API do Mercado Pago).
  PAGAMENTO: { ip: { max: 60, janelaMs: 15 * MIN }, conta: { max: 30, janelaMs: 15 * MIN } },
  // Conectar a conta do Mercado Pago (confere a senha do admin).
  CONECTAR_PAGAMENTO: { ip: { max: 10, janelaMs: HORA }, conta: { max: 5, janelaMs: HORA } },
  // Aceitar convite de professor (tentar tokens / criar conta pelo link).
  CONVITE: { ip: { max: 20, janelaMs: 15 * MIN } },
} satisfies Record<string, Regra>;

export type NomeRegra = keyof typeof REGRAS;

export const MENSAGEM_LIMITE_SEGURANCA = "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.";

/** Em desenvolvimento e nos testes fica desligado, salvo LIMITE_TENTATIVAS=ligado. */
export function limiteLigado(): boolean {
  return process.env.NODE_ENV === "production" || process.env.LIMITE_TENTATIVAS === "ligado";
}

let avisouSemIp = false;

/** IP do cliente pela configuração da hospedagem (ver IP_CABECALHO no .env.example). */
export function ipDaRequisicao(cabecalhos: Headers | undefined | null): string | null {
  const ip = cabecalhos ? ipDoCliente(cabecalhos, configIp()) : null;
  if (!ip && process.env.NODE_ENV === "production" && !avisouSemIp) {
    avisouSemIp = true;
    console.warn("[seguranca] IP do cliente não identificado: confira IP_CABECALHO/IP_PROXIES_CONFIAVEIS.");
  }
  return ip;
}

function chavesDa(nome: NomeRegra, dados: { ip: string | null; email?: string; usuarioId?: string }) {
  const regra: Regra = REGRAS[nome];
  const chaves: { chave: string; limite: Limite }[] = [];
  // Sem IP confiável, o limite por IP sairia um contador só para todo mundo
  // (um robô travaria o login de todos). Nesse caso valem só os limites por
  // e-mail e por conta.
  if (regra.ip && dados.ip) chaves.push({ chave: hmacSeguranca("ip", nome, dados.ip), limite: regra.ip });
  if (regra.ipEmail && dados.email) {
    chaves.push({
      chave: chaveIpEmail(nome, dados.ip, dados.email),
      limite: regra.ipEmail,
    });
  }
  if (regra.conta && dados.usuarioId) {
    chaves.push({ chave: hmacSeguranca("conta", nome, dados.usuarioId), limite: regra.conta });
  }
  return chaves;
}

function chaveIpEmail(nome: NomeRegra, ip: string | null, email: string) {
  return hmacSeguranca("id", nome, ip ?? "sem-ip", normalizarEmail(email));
}

export type ResultadoLimite = { ok: true } | { ok: false; segundos: number };

/**
 * Conta a tentativa em todas as chaves da regra. Passou do máximo em qualquer
 * uma: recusa, dizendo em quantos segundos libera. Falha ao contar não derruba
 * o login de ninguém: registra e deixa passar.
 */
export async function verificarLimite(
  nome: NomeRegra,
  dados: { cabecalhos?: Headers | null; email?: string; usuarioId?: string },
): Promise<ResultadoLimite> {
  if (!limiteLigado()) return { ok: true };
  // Fora do try: chave ausente em produção é erro de configuração, não "deixa passar".
  segredoSeguranca();
  try {
    const ip = ipDaRequisicao(dados.cabecalhos);
    const agora = new Date();
    let espera = 0;
    for (const { chave, limite } of chavesDa(nome, { ip, email: dados.email, usuarioId: dados.usuarioId })) {
      const r = await registrarTentativa(prisma, chave, limite.janelaMs, agora);
      if (r.contagem > limite.max) {
        espera = Math.max(espera, Math.ceil((r.expiraEm.getTime() - agora.getTime()) / 1000));
      }
    }
    return espera > 0 ? { ok: false, segundos: espera } : { ok: true };
  } catch (erro) {
    console.error("[seguranca] erro ao contar tentativa:", erro instanceof Error ? erro.message : "desconhecido");
    return { ok: true };
  }
}

/** Login certo: zera as falhas daquele e-mail naquele IP (o limite por IP continua). */
export async function zerarLimiteDoEmail(nome: NomeRegra, cabecalhos: Headers | null | undefined, email: string) {
  if (!limiteLigado()) return;
  try {
    await zerarTentativas(prisma, chaveIpEmail(nome, ipDaRequisicao(cabecalhos), email));
  } catch {
    // Só uma limpeza: se falhar, a janela vence sozinha.
  }
}

// --- Log de eventos ------------------------------------------------------------

const RETENCAO_DIAS = 90;

/**
 * Grava um evento de segurança (tabela eventos_seguranca + uma linha JSON no log
 * do servidor). Nunca recebe senha, token nem cookie; IP e e-mail viram HMAC.
 * Nunca lança erro: falha no log não pode derrubar login, cadastro nem nada.
 */
export async function registrarEvento(
  tipo: TipoEventoSeguranca,
  dados: { cabecalhos?: Headers | null; usuarioId?: string | null; email?: string | null; detalhe?: string } = {},
): Promise<void> {
  try {
    const ip = ipDaRequisicao(dados.cabecalhos);
    const detalhe = dados.detalhe?.slice(0, 60);
    await prisma.eventoSeguranca.create({
      data: {
        tipo,
        usuarioId: dados.usuarioId ?? null,
        chaveIp: ip ? hmacSeguranca("ip", "LOG", ip) : null,
        chaveEmail: dados.email ? hmacSeguranca("email", "LOG", normalizarEmail(dados.email)) : null,
        detalhe,
        navegador: dados.cabecalhos ? resumirNavegador(dados.cabecalhos.get("user-agent")) : null,
      },
    });
    // Linha estruturada para o log da hospedagem: só o tipo, a conta e o motivo.
    console.info(JSON.stringify({ evento: tipo, usuarioId: dados.usuarioId ?? undefined, detalhe }));
    // Retenção: de vez em quando apaga o que passou de 90 dias.
    if (Math.random() < 0.01) {
      await prisma.eventoSeguranca.deleteMany({
        where: { criadoEm: { lt: new Date(Date.now() - RETENCAO_DIAS * 24 * 60 * 60 * 1000) } },
      });
    }
  } catch (erro) {
    console.error("[seguranca] falha ao registrar evento", tipo, erro instanceof Error ? erro.message : "");
  }
}
