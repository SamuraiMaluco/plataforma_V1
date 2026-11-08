import "server-only";
import { gerarToken, hashToken } from "@app/db";
import type { prismaAdapter } from "better-auth/adapters/prisma";

// O Better Auth guarda o token da sessão como veio. Este invólucro em volta do
// adapter do Prisma faz o banco guardar SÓ o SHA-256 do token:
//   - criar sessão: gera um token próprio (32 bytes aleatórios), grava o hash e
//     devolve o token puro ao Better Auth (que o põe no cookie);
//   - procurar/alterar/apagar por token: troca o token pelo hash antes de ir ao
//     banco e devolve o token puro no resultado (o Better Auth reusa o valor
//     para renovar o cookie).
// Quem lê um backup do banco não consegue entrar na conta de ninguém.
// Também aplica o teto absoluto da sessão: passou de DURACAO_MAXIMA desde o
// login, a sessão deixa de existir mesmo que continue sendo usada.

type Fabrica = ReturnType<typeof prismaAdapter>;
type Adapter = ReturnType<Fabrica>;

const MODELO = "session";
export const DURACAO_MAXIMA_SESSAO_MS = 90 * 24 * 60 * 60 * 1000;

type Mapa = Map<string, string>; // hash -> token puro

function hashearWhere<W extends { field: string; value?: unknown }>(
  where: W[] | undefined,
  mapa: Mapa,
): W[] | undefined {
  if (!where) return where;
  return where.map((w) => {
    if (w.field !== "token") return w;
    const trocar = (v: unknown) => {
      if (typeof v !== "string") return v;
      const h = hashToken(v);
      mapa.set(h, v);
      return h;
    };
    return { ...w, value: Array.isArray(w.value) ? w.value.map(trocar) : trocar(w.value) } as W;
  });
}

function restaurar<T>(linha: T, mapa: Mapa): T {
  if (!linha || typeof linha !== "object") return linha;
  const token = (linha as { token?: unknown }).token;
  if (typeof token === "string" && mapa.has(token)) {
    return { ...linha, token: mapa.get(token) };
  }
  return linha;
}

function venceu(linha: unknown, agora = Date.now()): boolean {
  const criada = (linha as { createdAt?: unknown } | null)?.createdAt;
  const quando = criada instanceof Date ? criada.getTime() : typeof criada === "string" ? Date.parse(criada) : NaN;
  return Number.isFinite(quando) && agora - quando > DURACAO_MAXIMA_SESSAO_MS;
}

function envolver<A extends Omit<Adapter, "transaction">>(base: A): A {
  return {
    ...base,
    create: async (args) => {
      if (args.model !== MODELO) return base.create(args);
      const puro = gerarToken();
      const criado = await base.create({ ...args, data: { ...args.data, token: hashToken(puro) } });
      return { ...(criado as object), token: puro } as unknown as typeof criado;
    },
    findOne: async (args) => {
      if (args.model !== MODELO) return base.findOne(args);
      const mapa: Mapa = new Map();
      const linha = await base.findOne({ ...args, where: hashearWhere(args.where, mapa) ?? [] });
      if (linha && venceu(linha)) return null;
      return restaurar(linha, mapa);
    },
    findMany: async (args) => {
      if (args.model !== MODELO) return base.findMany(args);
      const mapa: Mapa = new Map();
      const linhas = await base.findMany({ ...args, where: hashearWhere(args.where, mapa) });
      return linhas.filter((l) => !venceu(l)).map((l) => restaurar(l, mapa));
    },
    count: async (args) =>
      args.model === MODELO ? base.count({ ...args, where: hashearWhere(args.where, new Map()) }) : base.count(args),
    update: async (args) => {
      if (args.model !== MODELO) return base.update(args);
      const mapa: Mapa = new Map();
      return restaurar(await base.update({ ...args, where: hashearWhere(args.where, mapa) ?? [] }), mapa);
    },
    updateMany: async (args) =>
      args.model === MODELO
        ? base.updateMany({ ...args, where: hashearWhere(args.where, new Map()) ?? [] })
        : base.updateMany(args),
    delete: async (args) =>
      args.model === MODELO
        ? base.delete({ ...args, where: hashearWhere(args.where, new Map()) ?? [] })
        : base.delete(args),
    deleteMany: async (args) =>
      args.model === MODELO
        ? base.deleteMany({ ...args, where: hashearWhere(args.where, new Map()) ?? [] })
        : base.deleteMany(args),
    consumeOne: async (args) => {
      if (args.model !== MODELO) return base.consumeOne(args);
      const mapa: Mapa = new Map();
      return restaurar(await base.consumeOne({ ...args, where: hashearWhere(args.where, mapa) ?? [] }), mapa);
    },
    incrementOne: async (args) => {
      if (args.model !== MODELO) return base.incrementOne(args);
      const mapa: Mapa = new Map();
      return restaurar(await base.incrementOne({ ...args, where: hashearWhere(args.where, mapa) ?? [] }), mapa);
    },
  };
}

/** Adapter do Prisma com tokens de sessão em hash (inclusive dentro de transações). */
export function adapterSeguro(fabrica: Fabrica): Fabrica {
  return (opcoes) => {
    const base = fabrica(opcoes);
    const envolvido = envolver(base);
    return {
      ...envolvido,
      transaction: base.transaction ? (cb) => base.transaction((trx) => cb(envolver(trx))) : base.transaction,
    } as Adapter;
  };
}
