import { expect, type Page, test } from "@playwright/test";
import { URL_MP } from "./mercadopago-simulado";
import {
  cadastrarEConfirmar,
  emailUnico,
  idPagamento,
  notificarPagamento,
  pagamentoSimulado,
  sql,
  tornarAdmin,
} from "./util";

// Pagamento pelo Mercado Pago (simulado): a notificação só vale com assinatura
// certa e o pedido só libera com o pagamento consultado na API batendo com o
// pedido (valor, moeda, referência). Repetição não duplica; estorno tira o acesso.
test.skip(({ isMobile }) => isMobile, "pagamentos testados no computador");

const s = Math.random().toString(36).slice(2, 7);

async function cursoPago(preco = 12_990) {
  const [c] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "precoCentavos", "acessoMeses", "atualizadoEm")
     VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', $3, 6, now()) RETURNING id, nome`,
    [
      `Curso Pago ${s} ${Math.random().toString(36).slice(2, 5)}`,
      `curso-pago-${s}-${Math.random().toString(36).slice(2, 6)}`,
      preco,
    ],
  );
  return c as { id: string; nome: string };
}

async function pedidoAberto(email: string, cursoId: string, valor = 12_990) {
  const [p] = await sql(
    `INSERT INTO pedidos (id, "usuarioId", "concursoId", "valorCentavos", "acessoMeses")
     SELECT gen_random_uuid(), u.id, $2, $3, 6 FROM usuarios u WHERE u.email = $1 RETURNING id, numero`,
    [email, cursoId, valor],
  );
  return p as { id: string; numero: number };
}

const statusDo = async (pedidoId: string) =>
  (await sql("SELECT status FROM pedidos WHERE id = $1", [pedidoId]))[0].status;
const matriculas = async (email: string, cursoId: string) =>
  (
    await sql(
      `SELECT m."expiraEm" FROM matriculas m JOIN usuarios u ON u.id = m."usuarioId" WHERE u.email = $1 AND m."concursoId" = $2`,
      [email, cursoId],
    )
  ).length;

async function novoAluno(page: Page, nome: string) {
  const email = emailUnico(`pag-${nome.toLowerCase()}`);
  await cadastrarEConfirmar(page, nome, email, "segura123");
  return email;
}

test("notificação: assinatura, valor, repetição e estorno", async ({ page, request }) => {
  const email = await novoAluno(page, "Ana");
  const curso = await cursoPago();
  const pedido = await pedidoAberto(email, curso.id);

  // Sem assinatura válida: 401 e nada muda.
  const pagamento = idPagamento();
  await pagamentoSimulado({ id: pagamento, pedidoId: pedido.id, valor: 129.9 });
  expect((await notificarPagamento(request, pagamento, { segredo: "chave-errada" })).status()).toBe(401);
  const semAssinatura = await request.post(`/api/pagamentos/mercadopago?data.id=${pagamento}&type=payment`, {
    data: { type: "payment", data: { id: pagamento } },
  });
  expect(semAssinatura.status()).toBe(401);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");

  // Pagamento aprovado com valor menor que o do pedido: não libera.
  const barato = idPagamento();
  await pagamentoSimulado({ id: barato, pedidoId: pedido.id, valor: 1 });
  expect((await notificarPagamento(request, barato)).status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");
  // Pagamento ainda pendente (Pix gerado, não pago): não libera.
  const pix = idPagamento();
  await pagamentoSimulado({ id: pix, pedidoId: pedido.id, valor: 129.9, status: "pending" });
  expect((await notificarPagamento(request, pix)).status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");
  // Pagamento que não existe no Mercado Pago: nada acontece.
  expect((await notificarPagamento(request, "999999999999")).status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");

  // Certo: libera. A mesma notificação de novo, e outra para o mesmo pagamento: uma matrícula só.
  const r1 = await notificarPagamento(request, pagamento, { notificacaoId: `n-${pagamento}` });
  expect(r1.status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("PAGO");
  expect((await notificarPagamento(request, pagamento, { notificacaoId: `n-${pagamento}` })).status()).toBe(200);
  expect((await notificarPagamento(request, pagamento)).status()).toBe(200);
  expect(await matriculas(email, curso.id)).toBe(1);
  const [ped] = await sql(`SELECT "mpPagamentoId", "confirmadoPor" FROM pedidos WHERE id = $1`, [pedido.id]);
  expect(ped.mpPagamentoId).toBe(pagamento);
  expect(ped.confirmadoPor).toBe(`mercadopago:${pagamento}`);
  // O registro da notificação não guarda o corpo nem dados do pagador.
  const eventos = await sql(`SELECT * FROM eventos_pagamento WHERE "recursoId" = $1`, [pagamento]);
  expect(eventos.length).toBeGreaterThan(0);
  expect(Object.keys(eventos[0]).sort()).toEqual(
    ["eventoId", "id", "processadoEm", "provedor", "recebidoEm", "recursoId", "resultado", "tipo"].sort(),
  );

  // Estorno: o pagamento passa a "refunded" e a notificação tira o acesso.
  await pagamentoSimulado({ id: pagamento, pedidoId: pedido.id, valor: 129.9, status: "refunded" });
  expect((await notificarPagamento(request, pagamento)).status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("ESTORNADO");
  expect(await matriculas(email, curso.id)).toBe(0);
  await page.goto(`/cursos/pedido/${pedido.id}`);
  await expect(page.getByText("O pagamento deste pedido foi devolvido")).toBeVisible();
});

test("volta do Mercado Pago confere o pagamento; pedido de outra pessoa é 404", async ({ page, browser }) => {
  const email = await novoAluno(page, "Beto");
  const curso = await cursoPago(4_990);
  const pedido = await pedidoAberto(email, curso.id, 4_990);
  const outro = await pedidoAberto(email, (await cursoPago(4_990)).id, 4_990);

  // Pagamento aprovado de OUTRO pedido na URL deste: não libera este.
  const deOutro = idPagamento();
  await pagamentoSimulado({ id: deOutro, pedidoId: outro.id, valor: 49.9 });
  await page.goto(`/cursos/pedido/${pedido.id}?payment_id=${deOutro}&status=approved`);
  await expect(page.getByRole("status").filter({ hasText: "Confirmando seu pagamento" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");
  // "status=approved" na URL não vale nada sem pagamento de verdade.
  expect(await statusDo(outro.id)).toBe("PENDENTE");

  // O pagamento certo na volta: libera sem esperar a notificação.
  const certo = idPagamento();
  await pagamentoSimulado({ id: certo, pedidoId: pedido.id, valor: 49.9 });
  await page.goto(`/cursos/pedido/${pedido.id}?payment_id=${certo}&status=approved`);
  await expect(page.getByText("Pagamento confirmado")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Abrir o curso" })).toBeVisible();

  // Outra pessoa abrindo a página do pedido: 404.
  const intruso = await browser.newPage();
  await novoAluno(intruso, "Caio");
  const r = await intruso.goto(`/cursos/pedido/${pedido.id}`);
  expect(r?.status()).toBe(404);
  await intruso.close();
});

test("admin: com o Mercado Pago ligado não existe confirmação manual", async ({ page }) => {
  const email = await novoAluno(page, "Dora");
  await tornarAdmin(email);
  const curso = await cursoPago();
  await pedidoAberto(email, curso.id);
  await page.goto("/admin/financeiro/pedidos");
  const linha = page.getByRole("listitem").filter({ hasText: curso.nome });
  await expect(linha.getByRole("button", { name: "Cancelar" })).toBeVisible();
  await expect(linha.getByRole("button", { name: "Confirmar pagamento" })).toHaveCount(0);
});

test("admin conecta o Mercado Pago pelo botão: senha, autorização, tokens cifrados, e desconecta", async ({
  page,
  browser,
}) => {
  const email = await novoAluno(page, "Eli");
  await tornarAdmin(email);
  await page.goto("/admin/financeiro/mercado-pago");
  await expect(page.getByText("Os pagamentos usam a chave configurada no servidor")).toBeVisible();
  await expect(page.getByText("configurada", { exact: true })).toBeVisible();

  // Senha errada: não sai do site.
  await page.getByLabel("Sua senha").fill("errada123");
  await page.getByRole("button", { name: "Conectar Mercado Pago" }).click();
  await expect(page.getByText("Senha incorreta.")).toBeVisible();

  // Senha certa: vai ao Mercado Pago (simulado), autoriza e volta conectado.
  await page.getByLabel("Sua senha").fill("segura123");
  await page.getByRole("button", { name: "Conectar Mercado Pago" }).click();
  await expect(page).toHaveURL(/\/admin\/financeiro\/mercado-pago\?conectado=1$/);
  await expect(page.getByRole("status").filter({ hasText: "Mercado Pago conectado" })).toBeVisible();
  await expect(page.getByText("nº 987654321")).toBeVisible();
  // No banco, os tokens estão cifrados.
  const [conexao] = await sql(`SELECT "accessToken", "refreshToken", "modoTeste" FROM conexoes_pagamento`);
  expect(conexao.accessToken).toMatch(/^v1\./);
  expect(conexao.accessToken).not.toContain("APP_USR");
  expect(conexao.refreshToken).not.toContain("TG-");
  expect(conexao.modoTeste).toBe(true);
  expect(
    await sql(
      `SELECT 1 FROM eventos_seguranca e JOIN usuarios u ON u.id = e."usuarioId" WHERE u.email = $1 AND tipo = 'PAGAMENTO_CONECTADO'`,
      [email],
    ),
  ).toHaveLength(1);

  // Um checkout novo já usa a conta conectada (o token dela), não a chave do servidor.
  const curso = await cursoPago();
  const aluno = await browser.newPage();
  const emailAluno = await novoAluno(aluno, "Fabi");
  const pedido = await pedidoAberto(emailAluno, curso.id);
  await aluno.goto(`/cursos/pedido/${pedido.id}`);
  await aluno.getByRole("button", { name: "Pagar agora" }).click();
  await expect(aluno.getByRole("heading", { name: "Checkout simulado" })).toBeVisible();
  const { token } = await (await fetch(`${URL_MP}/__simulado/ultimo-token`)).json();
  expect(token).toMatch(/^APP_USR-oauth-/);
  await aluno.close();

  // Volta forjada (sem o cookie desta sessão / state errado): não conecta outra conta.
  await page.goto("/api/admin/mercadopago/retorno?code=TG-falso&state=qualquer");
  await expect(page.getByRole("alert").filter({ hasText: "Comece de novo" })).toBeVisible();
  // Quem não é admin nem enxerga a rota.
  const intruso = await browser.newPage();
  await novoAluno(intruso, "Gil");
  expect((await intruso.goto("/api/admin/mercadopago/retorno?code=x&state=y"))?.status()).toBe(404);
  await intruso.close();

  // Desconecta: volta a valer a chave do servidor.
  await page.goto("/admin/financeiro/mercado-pago");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Desconectar conta" }).click();
  await expect(page.getByText("Conta do Mercado Pago desconectada.")).toBeVisible();
  expect(await sql(`SELECT 1 FROM conexoes_pagamento`)).toHaveLength(0);
});
