import { createHash, timingSafeEqual } from "node:crypto";
import { reconciliarPedidos } from "@/lib/reconciliacao";

// Chamada pelo agendador (serviço Cron do Railway, de hora em hora):
//   POST /api/tarefas/reconciliar   Authorization: Bearer <TAREFAS_SEGREDO>
// Sem TAREFAS_SEGREDO configurado a rota não existe (404). Resposta só com
// contagens: nada de dados de pedido, aluno ou token.

const nada = () => new Response("Não encontrado", { status: 404 });

function segredoConfere(enviado: string | null, esperado: string) {
  if (!enviado?.startsWith("Bearer ")) return false;
  // Compara os hashes (mesmo tamanho) em tempo constante.
  const a = createHash("sha256").update(enviado.slice(7)).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}

export async function POST(requisicao: Request) {
  const esperado = process.env.TAREFAS_SEGREDO || "";
  if (esperado.length < 32) return nada();
  if (!segredoConfere(requisicao.headers.get("authorization"), esperado)) return nada();
  try {
    const resumo = await reconciliarPedidos();
    return Response.json({ ok: true, ...resumo });
  } catch (erro) {
    console.error(JSON.stringify({ reconciliacao: "erro", motivo: erro instanceof Error ? erro.message : "?" }));
    return Response.json({ ok: false }, { status: 500 });
  }
}
