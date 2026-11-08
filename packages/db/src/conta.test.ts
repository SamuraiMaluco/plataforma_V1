import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  conferirTokenConta,
  confirmarTrocaDeEmail,
  criarTokenConta,
  hashToken,
  prisma,
  redefinirSenhaComToken,
  trocarSenhaDaConta,
} from "./index";

// Links de conta e mudanças sensíveis, contra o banco de verdade.
const temBanco = Boolean(process.env.DATABASE_URL);
const s = randomUUID().slice(0, 8);

describe.skipIf(!temBanco)("links de conta", () => {
  const id = `conta-${s}`;
  const outro = `conta-outro-${s}`;
  const sessao = (userId: string, n: number) =>
    prisma.session.create({
      data: { id: `${userId}-s${n}`, token: `t-${userId}-${n}`, userId, expiresAt: new Date(Date.now() + 3_600_000) },
    });

  beforeAll(async () => {
    await prisma.user.create({ data: { id, name: "Conta", email: `conta-${s}@teste.local` } });
    await prisma.user.create({ data: { id: outro, name: "Outro", email: `conta-outro-${s}@teste.local` } });
    await prisma.account.create({
      data: { id: `${id}-c`, accountId: id, providerId: "credential", userId: id, password: "hash-antigo" },
    });
  });
  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [id, outro] } } });
  });

  it("guarda só o hash, invalida o anterior e é de uso único", async () => {
    const primeiro = await criarTokenConta(prisma, { usuarioId: id, tipo: "REDEFINIR_SENHA", validadeMs: 60_000 });
    const segundo = await criarTokenConta(prisma, { usuarioId: id, tipo: "REDEFINIR_SENHA", validadeMs: 60_000 });
    expect(await prisma.tokenConta.count({ where: { hash: primeiro } })).toBe(0);
    expect(await prisma.tokenConta.count({ where: { hash: hashToken(segundo) } })).toBe(1);
    // O pedido novo matou o antigo.
    expect(await conferirTokenConta(prisma, primeiro, "REDEFINIR_SENHA")).toEqual({ ok: false, falha: "usado" });

    await sessao(id, 1);
    await sessao(id, 2);
    await sessao(outro, 1);
    expect(await redefinirSenhaComToken(prisma, segundo, "hash-novo")).toEqual({ ok: true, usuarioId: id });
    const conta = await prisma.account.findFirstOrThrow({ where: { userId: id, providerId: "credential" } });
    expect(conta.password).toBe("hash-novo");
    // Todas as sessões da pessoa caem; as dos outros não.
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    expect(await prisma.session.count({ where: { userId: outro } })).toBe(1);
    // Reusar o mesmo link não funciona.
    expect(await redefinirSenhaComToken(prisma, segundo, "hash-3")).toEqual({ ok: false, falha: "usado" });
    expect(await redefinirSenhaComToken(prisma, "inventado", "hash-3")).toEqual({ ok: false, falha: "invalido" });
  });

  it("link vencido não vale; tipo errado não vale", async () => {
    const t = await criarTokenConta(prisma, { usuarioId: id, tipo: "REDEFINIR_SENHA", validadeMs: -1 });
    expect(await redefinirSenhaComToken(prisma, t, "x")).toEqual({ ok: false, falha: "expirado" });
    const e = await criarTokenConta(prisma, {
      usuarioId: id,
      tipo: "TROCAR_EMAIL",
      validadeMs: 60_000,
      novoEmail: `novo-${s}@teste.local`,
    });
    expect(await redefinirSenhaComToken(prisma, e, "x")).toEqual({ ok: false, falha: "invalido" });
  });

  it("dois cliques ao mesmo tempo: só um redefine", async () => {
    const t = await criarTokenConta(prisma, { usuarioId: id, tipo: "REDEFINIR_SENHA", validadeMs: 60_000 });
    const r = await Promise.allSettled([1, 2, 3].map((n) => redefinirSenhaComToken(prisma, t, `hash-${n}`)));
    const certos = r.filter((x) => x.status === "fulfilled" && x.value.ok).length;
    expect(certos).toBe(1);
  });

  it("conta só com Google ganha login com senha pelo link", async () => {
    const t = await criarTokenConta(prisma, { usuarioId: outro, tipo: "REDEFINIR_SENHA", validadeMs: 60_000 });
    expect((await redefinirSenhaComToken(prisma, t, "hash-g")).ok).toBe(true);
    expect(await prisma.account.count({ where: { userId: outro, providerId: "credential" } })).toBe(1);
  });

  it("troca de senha logado derruba todas as sessões e os links pendentes", async () => {
    await sessao(id, 3);
    const pendente = await criarTokenConta(prisma, { usuarioId: id, tipo: "REDEFINIR_SENHA", validadeMs: 60_000 });
    await trocarSenhaDaConta(prisma, id, "hash-trocado");
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    expect(await conferirTokenConta(prisma, pendente, "REDEFINIR_SENHA")).toEqual({ ok: false, falha: "usado" });
  });

  it("troca de e-mail: confirma, derruba sessões e recusa endereço tomado", async () => {
    await sessao(id, 4);
    const novo = `novo-${s}@teste.local`;
    const t = await criarTokenConta(prisma, {
      usuarioId: id,
      tipo: "TROCAR_EMAIL",
      validadeMs: 60_000,
      novoEmail: novo,
    });
    const r = await confirmarTrocaDeEmail(prisma, t);
    expect(r).toMatchObject({ ok: true, usuarioId: id, emailNovo: novo });
    expect((await prisma.user.findUniqueOrThrow({ where: { id } })).email).toBe(novo);
    expect(await prisma.session.count({ where: { userId: id } })).toBe(0);
    // Endereço que já é de outra conta.
    const tomado = await criarTokenConta(prisma, {
      usuarioId: id,
      tipo: "TROCAR_EMAIL",
      validadeMs: 60_000,
      novoEmail: `conta-outro-${s}@teste.local`,
    });
    expect(await confirmarTrocaDeEmail(prisma, tomado)).toEqual({ ok: false, falha: "em_uso" });
  });
});
