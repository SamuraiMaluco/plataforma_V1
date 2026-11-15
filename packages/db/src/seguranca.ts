import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { isIP } from "node:net";
import type { PrismaClient } from "./generated/prisma/client";

// Peças de segurança sem dependência do Next: HMAC das chaves, IP do cliente,
// tokens e o contador de tentativas. Ficam aqui (pacote só do servidor) para
// serem testadas contra o banco de verdade.

// --- Segredo e HMAC ------------------------------------------------------------

const SEGREDO_DEV = "somente-desenvolvimento-nunca-use-em-producao-0000";
let avisouSegredo = false;

/**
 * Chave do HMAC das chaves de segurança. Em produção, ausente ou curta é erro
 * de configuração: nada de cair num valor fraco em silêncio.
 */
export function segredoSeguranca(env: NodeJS.ProcessEnv = process.env): string {
  const segredo = env.SECURITY_HASH_SECRET;
  if (segredo && segredo.length >= 32) return segredo;
  if (env.NODE_ENV === "production") {
    throw new Error("SECURITY_HASH_SECRET ausente ou curta (mínimo 32 caracteres). Configure no servidor.");
  }
  if (!avisouSegredo) {
    avisouSegredo = true;
    console.warn("[seguranca] SECURITY_HASH_SECRET não definida: usando uma chave só de desenvolvimento.");
  }
  return SEGREDO_DEV;
}

/** HMAC-SHA256 das partes ("ip|LOGIN|1.2.3.4"). Só o resultado vai para o banco. */
export function hmacSeguranca(...partes: string[]): string {
  return createHmac("sha256", segredoSeguranca()).update(partes.join("|")).digest("base64url");
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

// --- Cifragem de segredos guardados no banco ---------------------------------------

function chaveCifragem(finalidade: string): Buffer {
  return Buffer.from(hkdfSync("sha256", segredoSeguranca(), "plataforma", `cifra:${finalidade}`, 32));
}

/**
 * Cifra um segredo para guardar no banco (AES-256-GCM, chave derivada de
 * SECURITY_HASH_SECRET por finalidade). Formato: "v1.iv.tag.texto" em base64url.
 * Trocar SECURITY_HASH_SECRET torna o que foi cifrado ilegível (é o esperado:
 * basta conectar de novo).
 */
export function cifrar(texto: string, finalidade: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chaveCifragem(finalidade), iv);
  const cifrado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), cifrado.toString("base64url")].join(
    ".",
  );
}

/** Decifra; null se o texto foi alterado, é de outra finalidade ou a chave mudou. */
export function decifrar(valor: string, finalidade: string): string | null {
  const [versao, iv, tag, dados] = valor.split(".");
  if (versao !== "v1" || !iv || !tag || dados === undefined) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", chaveCifragem(finalidade), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(dados, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** Valor assinado (HMAC) para guardar em cookie: "dados.assinatura". */
export function assinarValor(dados: string, finalidade: string): string {
  return `${dados}.${hmacSeguranca("assinado", finalidade, dados)}`;
}

/** Devolve os dados se a assinatura confere; senão null. */
export function lerValorAssinado(valor: string | null | undefined, finalidade: string): string | null {
  if (!valor) return null;
  const i = valor.lastIndexOf(".");
  if (i <= 0) return null;
  const dados = valor.slice(0, i);
  const esperado = Buffer.from(hmacSeguranca("assinado", finalidade, dados));
  const recebido = Buffer.from(valor.slice(i + 1));
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido) ? dados : null;
}

/** Par PKCE: verificador aleatório e o desafio S256 dele. */
export function parPkce(): { verificador: string; desafio: string } {
  const verificador = randomBytes(48).toString("base64url");
  return { verificador, desafio: createHash("sha256").update(verificador).digest("base64url") };
}

// --- Tokens ------------------------------------------------------------------

/** 32 bytes aleatórios em base64url (43 caracteres). Vai só no cookie ou no link. */
export function gerarToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 do token: é isto que o banco guarda. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("base64url");
}

// --- Confirmação de identidade antes de vincular o Google -------------------------

/**
 * Prova de curta duração de que a pessoa acabou de digitar a senha nesta
 * sessão: "expira.HMAC(usuario, sessão, expira)". Vai num cookie HttpOnly e é
 * conferida antes de iniciar o vínculo com o Google.
 */
export function assinarVinculo(usuarioId: string, sessaoId: string, validadeMs: number, agora = Date.now()): string {
  const expira = agora + validadeMs;
  return `${expira}.${hmacSeguranca("vinculo", usuarioId, sessaoId, String(expira))}`;
}

export function conferirVinculo(
  valor: string | null | undefined,
  usuarioId: string,
  sessaoId: string,
  agora = Date.now(),
): boolean {
  if (!valor) return false;
  const [textoExpira = "", assinatura = ""] = valor.split(".");
  const expira = Number(textoExpira);
  if (!Number.isFinite(expira) || expira < agora) return false;
  const esperado = Buffer.from(hmacSeguranca("vinculo", usuarioId, sessaoId, textoExpira));
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

// --- IP do cliente -------------------------------------------------------------

export type ConfigIp = {
  /** Cabeçalho que o proxy da hospedagem preenche. */
  cabecalho: string;
  /** Quantos proxies confiáveis acrescentam ao x-forwarded-for (contando da direita). */
  proxies: number;
};

/**
 * Padrão: x-forwarded-for, último valor. Cada proxy ACRESCENTA à direita o IP
 * de quem falou com ele; o cliente só consegue forjar valores à esquerda. Com
 * Cloudflare na frente: IP_CABECALHO=cf-connecting-ip.
 */
export function configIp(env: NodeJS.ProcessEnv = process.env): ConfigIp {
  return {
    cabecalho: (env.IP_CABECALHO || "x-forwarded-for").trim().toLowerCase(),
    proxies: Math.max(1, Math.floor(Number(env.IP_PROXIES_CONFIAVEIS) || 1)),
  };
}

/** IP do cliente segundo a configuração, ou null quando não dá para confiar. */
export function ipDoCliente(cabecalhos: Headers, config: ConfigIp): string | null {
  const bruto = cabecalhos.get(config.cabecalho);
  if (!bruto) return null;
  if (config.cabecalho === "x-forwarded-for") {
    const lista = bruto
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    return normalizarIp(lista[lista.length - config.proxies]);
  }
  // Cabeçalho de valor único (cf-connecting-ip, x-real-ip): lista é sinal de forja.
  if (bruto.includes(",")) return null;
  return normalizarIp(bruto);
}

/**
 * IPv4 como está; IPv6 vira o prefixo /64 (um provedor entrega um /64 inteiro
 * a cada cliente: contar endereço por endereço deixaria trocar de IP à vontade).
 */
export function normalizarIp(valor: string | undefined): string | null {
  if (!valor) return null;
  let ip = valor.trim();
  if (ip.startsWith("[")) ip = ip.slice(1, ip.indexOf("]"));
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(":"));
  if (ip.toLowerCase().startsWith("::ffff:") && isIP(ip.slice(7)) === 4) ip = ip.slice(7);
  const zona = ip.indexOf("%");
  if (zona >= 0) ip = ip.slice(0, zona);
  const tipo = isIP(ip);
  if (tipo === 4) return ip;
  if (tipo === 6) return prefixo64(ip);
  return null;
}

function prefixo64(ip: string): string {
  const grupos = (parte: string) =>
    parte ? parte.split(":").flatMap((g) => (g.includes(".") ? ["0", "0"] : [g])) : [];
  let todos: string[];
  if (ip.includes("::")) {
    const [esq = "", dir = ""] = ip.split("::");
    const a = grupos(esq);
    const b = grupos(dir);
    todos = [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill("0"), ...b];
  } else {
    todos = grupos(ip);
  }
  return `${todos
    .slice(0, 4)
    .map((g) => Number.parseInt(g, 16).toString(16))
    .join(":")}::/64`;
}

// --- Contador de tentativas ------------------------------------------------------

/**
 * Soma uma tentativa na janela da chave e devolve a contagem e quando a janela
 * acaba. A janela começa na primeira tentativa (não no relógio cheio) e, vencida,
 * recomeça do zero: não existe bloqueio permanente. Um comando só (atômico).
 */
export async function registrarTentativa(
  cliente: PrismaClient,
  chave: string,
  janelaMs: number,
  agora = new Date(),
): Promise<{ contagem: number; expiraEm: Date }> {
  const fim = new Date(agora.getTime() + janelaMs);
  const [linha] = await cliente.$queryRaw<{ contagem: number; expiraEm: Date }[]>`
    INSERT INTO limites_seguranca (chave, contagem, "expiraEm") VALUES (${chave}, 1, ${fim})
    ON CONFLICT (chave) DO UPDATE SET
      contagem = CASE WHEN limites_seguranca."expiraEm" > ${agora} THEN limites_seguranca.contagem + 1 ELSE 1 END,
      "expiraEm" = CASE WHEN limites_seguranca."expiraEm" > ${agora} THEN limites_seguranca."expiraEm" ELSE EXCLUDED."expiraEm" END
    RETURNING contagem, "expiraEm"`;
  // De vez em quando, limpa as janelas vencidas (a tabela não cresce sem fim).
  if (Math.random() < 0.01) {
    await cliente.limiteSeguranca.deleteMany({ where: { expiraEm: { lt: agora } } });
  }
  return { contagem: linha?.contagem ?? 0, expiraEm: linha?.expiraEm ?? fim };
}

/** Zera um contador (ex.: login certo zera as falhas daquele e-mail naquele IP). */
export async function zerarTentativas(cliente: PrismaClient, chave: string): Promise<void> {
  await cliente.limiteSeguranca.deleteMany({ where: { chave } });
}

// --- Navegador ---------------------------------------------------------------

/**
 * "Chrome · Windows" a partir do User-Agent. Só família do navegador e do
 * sistema, sem versão: basta para a pessoa reconhecer o aparelho, e não serve
 * de impressão digital.
 */
export function resumirNavegador(userAgent: string | null | undefined): string {
  const ua = (userAgent ?? "").slice(0, 512);
  if (!ua) return "Navegador desconhecido";
  const navegador = /Edg(e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser\//.test(ua)
        ? "Samsung Internet"
        : /Firefox\/|FxiOS\//.test(ua)
          ? "Firefox"
          : /Chrome\/|CriOS\//.test(ua)
            ? "Chrome"
            : /Safari\//.test(ua)
              ? "Safari"
              : "Navegador desconhecido";
  const sistema = /iPhone|iPod/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Mac OS X|Macintosh/.test(ua)
              ? "macOS"
              : /Linux/.test(ua)
                ? "Linux"
                : null;
  return sistema ? `${navegador} · ${sistema}` : navegador;
}
