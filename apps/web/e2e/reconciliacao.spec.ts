import { expect, test } from "./base";
import { SEGREDO_TAREFAS, URL_MP } from "./mercadopago-simulado";
import {
  aceitarConfirmacao,
  cadastrarEConfirmar,
  emailUnico,
  idPagamento,
  pagamentoSimulado,
  semContaConectada,
  sql,
  tornarAdmin,
} from "./util";

// Reconciliação: pedido pago cuja notificação nunca chegou (e o aluno não
// voltou à página) é encontrado pela conferência de hora em hora, sem depender
// do webhook. Seguro de repetir; falha temporária fica para a próxima rodada.
test.skip(({ isMobile }) => isMobile, "pagamentos testados no computador");
test.beforeEach(async () => {
  await semContaConectada();
});

const s = Math.random().toString(36).slice(2, 7);

async function pedidoComCheckout(email: string, valor = 9_990) {
  const [curso] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "precoCentavos", "acessoMeses", "atualizadoEm")
     VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', $3, 6, now()) RETURNING id`,
    [`Curso Reconciliado ${s} ${Math.random()}`, `curso-rec-${s}-${Math.random().toString(36).slice(2, 7)}`, valor],
  );
  const [pedido] = await sql(
    `INSERT INTO pedidos (id, "usuarioId", "concursoId", "valorCentavos", "acessoMeses", "mpPreferenciaId")
     SELECT gen_random_uuid(), u.id, $2, $3, 6, 'pref-teste' FROM usuarios u WHERE u.email = $1 RETURNING id, numero`,
    [email, curso.id, valor],
  );
  return { cursoId: curso.id as string, pedidoId: pedido.id as string, numero: pedido.numero as number };
}

const status = async (pedidoId: string) =>
  (await sql("SELECT status FROM pedidos WHERE id = $1", [pedidoId]))[0].status as string;
const nMatriculas = async (email: string, cursoId: string) =>
  (
    await sql(
      `SELECT 1 FROM matriculas m JOIN usuarios u ON u.id = m."usuarioId" WHERE u.email = $1 AND m."concursoId" = $2`,
      [email, cursoId],
    )
  ).length;

test("agendador libera pedido pago sem notificação; repetir não duplica; falha temporária não perde", async ({
  page,
  request,
}) => {
  const email = emailUnico("rec-aluno");
  await cadastrarEConfirmar(page, "Rita", email, "segura123");

  // Sem segredo (ou errado), a rota não existe.
  expect((await request.post("/api/tarefas/reconciliar")).status()).toBe(404);
  expect(
    (await request.post("/api/tarefas/reconciliar", { headers: { authorization: "Bearer errado" } })).status(),
  ).toBe(404);
  const rodar = () =>
    request.post("/api/tarefas/reconciliar", { headers: { authorization: `Bearer ${SEGREDO_TAREFAS}` } });

  // Pagamento recusado: continua pendente.
  const recusado = await pedidoComCheckout(email);
  await pagamentoSimulado({ id: idPagamento(), pedidoId: recusado.pedidoId, valor: 99.9, status: "rejected" });
  // Pagamento aprovado, mas a notificação nunca chegou.
  const aprovado = await pedidoComCheckout(email);
  await pagamentoSimulado({ id: idPagamento(), pedidoId: aprovado.pedidoId, valor: 99.9 });

  // Falha temporária da API: nada é liberado nem perdido; a rodada só conta a falha.
  await fetch(`${URL_MP}/__simulado/falhar`, { method: "POST", body: JSON.stringify({ vezes: 500 }) });
  const comFalha = await (await rodar()).json();
  expect(comFalha.ok).toBe(true);
  expect(comFalha.falhas).toBeGreaterThan(0);
  expect(await status(aprovado.pedidoId)).toBe("PENDENTE");
  await fetch(`${URL_MP}/__simulado/falhar`, { method: "POST", body: JSON.stringify({ vezes: 0 }) });

  // Próxima rodada: libera o aprovado, não o recusado.
  const r = await rodar();
  expect(r.status()).toBe(200);
  const corpo = await r.json();
  expect(corpo.liberados).toBeGreaterThanOrEqual(1);
  expect(JSON.stringify(corpo)).not.toMatch(/TEST-|token|@/);
  expect(await status(aprovado.pedidoId)).toBe("PAGO");
  expect(await status(recusado.pedidoId)).toBe("PENDENTE");
  expect(await nMatriculas(email, aprovado.cursoId)).toBe(1);
  expect(await nMatriculas(email, recusado.cursoId)).toBe(0);

  // Repetir não duplica nada.
  const [antes] = await sql(`SELECT "expiraEm" FROM matriculas WHERE "concursoId" = $1`, [aprovado.cursoId]);
  await rodar();
  const [depois] = await sql(`SELECT "expiraEm" FROM matriculas WHERE "concursoId" = $1`, [aprovado.cursoId]);
  expect(depois.expiraEm).toEqual(antes.expiraEm);

  // Estorno que também não foi notificado: a conferência dos pagos tira o acesso.
  const [pago] = await sql(`SELECT "mpPagamentoId" FROM pedidos WHERE id = $1`, [aprovado.pedidoId]);
  await pagamentoSimulado({ id: pago.mpPagamentoId, pedidoId: aprovado.pedidoId, valor: 99.9, status: "refunded" });
  await rodar();
  expect(await status(aprovado.pedidoId)).toBe("ESTORNADO");
  expect(await nMatriculas(email, aprovado.cursoId)).toBe(0);
});

test("admin confere os pendentes na hora pelo botão", async ({ page }) => {
  const emailAluno = emailUnico("rec-botao");
  await cadastrarEConfirmar(page, "Beto", emailAluno, "segura123");
  const pedido = await pedidoComCheckout(emailAluno);
  await pagamentoSimulado({ id: idPagamento(), pedidoId: pedido.pedidoId, valor: 99.9 });

  await page.context().clearCookies();
  const emailAdmin = emailUnico("rec-admin");
  await cadastrarEConfirmar(page, "Admin Rec", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  await page.goto("/admin/financeiro/pedidos");
  aceitarConfirmacao(page);
  await page.getByRole("button", { name: "Conferir com o Mercado Pago" }).click();
  await expect(page.getByText(/Conferência feita: .*liberado/)).toBeVisible();
  expect(await status(pedido.pedidoId)).toBe("PAGO");
});
