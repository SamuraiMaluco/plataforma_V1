import { createHash, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import {
  assinarValor,
  assinarVinculo,
  cifrar,
  conferirVinculo,
  configIp,
  decifrar,
  gerarToken,
  hashToken,
  hmacSeguranca,
  ipDoCliente,
  lerValorAssinado,
  normalizarIp,
  parPkce,
  prisma,
  registrarTentativa,
  resumirNavegador,
  segredoSeguranca,
  zerarTentativas,
} from "./index";

const h = (valores: Record<string, string>) => new Headers(valores);

describe("IP do cliente", () => {
  const padrao = configIp({ NODE_ENV: "test" });

  it("usa o último valor do x-forwarded-for (o que o proxy acrescentou)", () => {
    // O cliente forjou "6.6.6.6" à esquerda; o proxy acrescentou o IP real.
    expect(ipDoCliente(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" }), padrao)).toBe("203.0.113.9");
    expect(ipDoCliente(h({ "x-forwarded-for": "203.0.113.9" }), padrao)).toBe("203.0.113.9");
  });

  it("com dois proxies confiáveis, pega o penúltimo", () => {
    const dois = configIp({ NODE_ENV: "test", IP_PROXIES_CONFIAVEIS: "2" });
    expect(ipDoCliente(h({ "x-forwarded-for": "6.6.6.6, 203.0.113.9, 10.0.0.1" }), dois)).toBe("203.0.113.9");
    // Lista menor que o número de proxies: não dá para confiar.
    expect(ipDoCliente(h({ "x-forwarded-for": "10.0.0.1" }), dois)).toBeNull();
  });

  it("cabeçalho de valor único configurado; lista nele é recusada", () => {
    const cf = configIp({ NODE_ENV: "test", IP_CABECALHO: "CF-Connecting-IP" });
    expect(ipDoCliente(h({ "cf-connecting-ip": "198.51.100.7", "x-forwarded-for": "1.1.1.1" }), cf)).toBe(
      "198.51.100.7",
    );
    expect(ipDoCliente(h({ "cf-connecting-ip": "1.1.1.1, 2.2.2.2" }), cf)).toBeNull();
    expect(ipDoCliente(h({ "x-forwarded-for": "1.1.1.1" }), cf)).toBeNull();
  });

  it("valida e normaliza", () => {
    expect(normalizarIp("lixo")).toBeNull();
    expect(normalizarIp("")).toBeNull();
    expect(normalizarIp("::ffff:192.0.2.1")).toBe("192.0.2.1");
    expect(normalizarIp("192.0.2.1:5555")).toBe("192.0.2.1");
    expect(normalizarIp("[2001:db8::1]:443")).toBe("2001:db8:0:0::/64");
    // Dois endereços do mesmo /64 contam juntos.
    expect(normalizarIp("2001:db8:1:2:aaaa::1")).toBe(normalizarIp("2001:db8:1:2:bbbb:cccc:dddd:eeee"));
    expect(normalizarIp("2001:db8:1:3::1")).not.toBe(normalizarIp("2001:db8:1:2::1"));
  });
});

describe("segredo, HMAC e tokens", () => {
  it("produção sem SECURITY_HASH_SECRET é erro", () => {
    expect(() => segredoSeguranca({ NODE_ENV: "production" })).toThrow(/SECURITY_HASH_SECRET/);
    expect(() => segredoSeguranca({ NODE_ENV: "production", SECURITY_HASH_SECRET: "curta" })).toThrow();
    expect(segredoSeguranca({ NODE_ENV: "production", SECURITY_HASH_SECRET: "x".repeat(32) })).toBe("x".repeat(32));
  });

  it("HMAC não contém o dado e muda com a regra", () => {
    const a = hmacSeguranca("ip", "LOGIN", "203.0.113.9");
    expect(a).not.toContain("203.0.113.9");
    expect(a).toHaveLength(43);
    expect(hmacSeguranca("ip", "CADASTRO", "203.0.113.9")).not.toBe(a);
    expect(hmacSeguranca("ip", "LOGIN", "203.0.113.9")).toBe(a);
  });

  it("token tem 32 bytes e o hash é estável", () => {
    const t = gerarToken();
    expect(Buffer.from(t, "base64url")).toHaveLength(32);
    expect(gerarToken()).not.toBe(t);
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).not.toBe(t);
  });
});

describe("confirmação antes de vincular o Google", () => {
  it("vale só para a mesma conta e sessão, e só até expirar", () => {
    const agora = Date.now();
    const v = assinarVinculo("u1", "s1", 60_000, agora);
    expect(conferirVinculo(v, "u1", "s1", agora + 1000)).toBe(true);
    expect(conferirVinculo(v, "u2", "s1", agora + 1000)).toBe(false);
    expect(conferirVinculo(v, "u1", "s2", agora + 1000)).toBe(false);
    expect(conferirVinculo(v, "u1", "s1", agora + 61_000)).toBe(false);
    // Mexer na validade invalida a assinatura.
    const [, assinatura] = v.split(".");
    expect(conferirVinculo(`${agora + 999_999}.${assinatura}`, "u1", "s1", agora)).toBe(false);
    expect(conferirVinculo("lixo", "u1", "s1", agora)).toBe(false);
    expect(conferirVinculo(undefined, "u1", "s1", agora)).toBe(false);
  });
});

describe("cifragem, valor assinado e PKCE", () => {
  it("cifra e decifra; outra finalidade ou texto alterado não abrem", () => {
    const c = cifrar("APP_USR-segredo-123", "mercadopago");
    expect(c).not.toContain("segredo");
    expect(cifrar("APP_USR-segredo-123", "mercadopago")).not.toBe(c);
    expect(decifrar(c, "mercadopago")).toBe("APP_USR-segredo-123");
    expect(decifrar(c, "outra")).toBeNull();
    const partes = c.split(".");
    partes[3] = `${partes[3]?.slice(0, -2)}AA`;
    expect(decifrar(partes.join("."), "mercadopago")).toBeNull();
    expect(decifrar("lixo", "mercadopago")).toBeNull();
  });
  it("valor assinado não aceita alteração nem outra finalidade", () => {
    const v = assinarValor("abc.def", "oauth");
    expect(lerValorAssinado(v, "oauth")).toBe("abc.def");
    expect(lerValorAssinado(v.replace("abc", "abd"), "oauth")).toBeNull();
    expect(lerValorAssinado(v, "outra")).toBeNull();
    expect(lerValorAssinado(undefined, "oauth")).toBeNull();
  });
  it("PKCE: desafio é o SHA-256 do verificador", () => {
    const { verificador, desafio } = parPkce();
    expect(verificador.length).toBeGreaterThanOrEqual(43);
    expect(desafio).toBe(createHash("sha256").update(verificador).digest("base64url"));
  });
});

describe("resumo do navegador", () => {
  it("só família do navegador e do sistema", () => {
    expect(
      resumirNavegador(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      ),
    ).toBe("Chrome · Windows");
    expect(
      resumirNavegador(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      ),
    ).toBe("Safari · iPhone");
    expect(
      resumirNavegador(
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      ),
    ).toBe("Edge · Windows");
    expect(resumirNavegador("Mozilla/5.0 (Android 14; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0")).toBe(
      "Firefox · Android",
    );
    expect(resumirNavegador("")).toBe("Navegador desconhecido");
    expect(resumirNavegador("curl/8.0")).toBe("Navegador desconhecido");
  });
});

describe.skipIf(!process.env.DATABASE_URL)("contador de tentativas", () => {
  const chave = `teste-${randomUUID()}`;
  afterAll(() => zerarTentativas(prisma, chave));

  it("conta na janela, recomeça depois dela e zera", async () => {
    const t0 = new Date();
    expect((await registrarTentativa(prisma, chave, 60_000, t0)).contagem).toBe(1);
    const segunda = await registrarTentativa(prisma, chave, 60_000, new Date(t0.getTime() + 1000));
    expect(segunda.contagem).toBe(2);
    // A janela não estica com novas tentativas.
    expect(segunda.expiraEm.getTime()).toBe(t0.getTime() + 60_000);
    // Janela vencida: recomeça em 1 (sem bloqueio permanente).
    expect((await registrarTentativa(prisma, chave, 60_000, new Date(t0.getTime() + 61_000))).contagem).toBe(1);
    await zerarTentativas(prisma, chave);
    expect((await registrarTentativa(prisma, chave, 60_000)).contagem).toBe(1);
  });

  it("concorrência não fura a conta", async () => {
    const outra = `${chave}-c`;
    const resultados = await Promise.all(Array.from({ length: 20 }, () => registrarTentativa(prisma, outra, 60_000)));
    expect(Math.max(...resultados.map((r) => r.contagem))).toBe(20);
    await zerarTentativas(prisma, outra);
  });
});
