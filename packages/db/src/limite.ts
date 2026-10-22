import type { PrismaClient } from "./generated/prisma/client";

/**
 * Soma uma ação na janela atual e devolve quantas já houve nela. Um único
 * comando (upsert atômico): duas requisições ao mesmo tempo não furam a conta,
 * e vale com vários servidores, porque a contagem fica no banco.
 */
export async function registrarAcao(cliente: PrismaClient, chave: string, janelaMs = 60_000, agora = Date.now()) {
  const janela = BigInt(Math.floor(agora / janelaMs));
  const [linha] = await cliente.$queryRaw<{ contagem: number }[]>`
    INSERT INTO limites_acao (chave, janela, contagem) VALUES (${chave}, ${janela}, 1)
    ON CONFLICT (chave) DO UPDATE SET
      contagem = CASE WHEN limites_acao.janela = EXCLUDED.janela THEN limites_acao.contagem + 1 ELSE 1 END,
      janela = EXCLUDED.janela
    RETURNING contagem`;
  return linha?.contagem ?? 0;
}
