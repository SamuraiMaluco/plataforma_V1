import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import { URL_MP } from "./mercadopago-simulado";
import {
  cadastrarEConfirmar,
  emailUnico,
  idPagamento,
  notificarPagamento,
  pagamentoSimulado,
  semContaConectada,
  sql,
  tornarAdmin,
} from "./util";

// Pagamento pelo Mercado Pago (simulado): a notificação só vale com assinatura
// certa e o pedido só libera com o pagamento consultado na API batendo com o
// pedido (valor, moeda, referência). Repetição não duplica; estorno tira o acesso.
test.skip(({ isMobile }) => isMobile, "pagamentos testados no computador");

const s = Math.random().toString(36).slice(2, 7);

// Cada teste começa sem conta conectada (vale a chave do servidor, conta do simulado):
// um teste que trocou de conta e parou no meio não contamina os outros.
test.beforeEach(async () => {
  await semContaConectada();
});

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

  // Troca de conta (Ciclo 3): conecta OUTRA conta; a anterior fica no histórico e
  // o pedido aberto nela continua liberando com o pagamento feito nela.
  const pedidoNaContaAntiga = (await sql(`SELECT id, numero FROM pedidos WHERE "mpContaId" = '987654321' LIMIT 1`))[0];
  expect(pedidoNaContaAntiga).toBeTruthy();
  await fetch(`${URL_MP}/__simulado/proxima-conta`, { method: "POST", body: JSON.stringify({ conta: "111222333" }) });
  await page.goto("/admin/financeiro/mercado-pago");
  await page.getByLabel("Sua senha").fill("segura123");
  await page.getByRole("button", { name: "Conectar outra conta" }).click();
  await expect(page).toHaveURL(/conectado=1$/);
  await expect(page.getByText("nº 111222333")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contas anteriores" })).toBeVisible();
  await expect(page.getByText("nº 987654321")).toBeVisible();
  expect(await sql(`SELECT "contaId" FROM conexoes_pagamento WHERE ativa ORDER BY 1`)).toEqual([
    { contaId: "111222333" },
  ]);
  const idAntigo = idPagamento();
  await pagamentoSimulado({ id: idAntigo, pedidoId: pedidoNaContaAntiga.id, valor: 129.9, conta: "987654321" });
  expect((await notificarPagamento(page.request, idAntigo)).status()).toBe(200);
  await expect.poll(() => statusDo(pedidoNaContaAntiga.id)).toBe("PAGO");

  // Desconectar pede a senha de novo; a conta fica no histórico (nunca é apagada).
  await page.goto("/admin/financeiro/mercado-pago");
  await page.getByRole("button", { name: "Desconectar conta" }).click();
  await page.getByLabel("Sua senha para desconectar").fill("errada123");
  await page.getByRole("button", { name: "Desconectar", exact: true }).click();
  await expect(page.getByText("Senha incorreta.")).toBeVisible();
  await page.getByLabel("Sua senha para desconectar").fill("segura123");
  await page.getByRole("button", { name: "Desconectar", exact: true }).click();
  await expect(page.getByText("Conta desconectada.")).toBeVisible();
  expect(await sql(`SELECT 1 FROM conexoes_pagamento WHERE ativa`)).toHaveLength(0);
  expect(await sql(`SELECT 1 FROM conexoes_pagamento`)).toHaveLength(2);
  await fetch(`${URL_MP}/__simulado/proxima-conta`, { method: "POST", body: JSON.stringify({ conta: "987654321" }) });
});

test("pagamento para outra conta não libera e vira ocorrência; pago duas vezes também", async ({ page }) => {
  const email = await novoAluno(page, "Ivo");
  const curso = await cursoPago();
  const pedido = await pedidoAberto(email, curso.id);

  // Aprovado, valor certo, referência certa... mas recebido por OUTRA conta.
  const idOutraConta = idPagamento();
  await pagamentoSimulado({ id: idOutraConta, pedidoId: pedido.id, valor: 129.9, conta: "555000555" });
  // A notificação não acha o pagamento em nenhuma conta da plataforma: nada muda.
  expect((await notificarPagamento(page.request, idOutraConta)).status()).toBe(200);
  expect(await statusDo(pedido.id)).toBe("PENDENTE");
  expect(await matriculas(email, curso.id)).toBe(0);

  // Pago (certo) e pago de novo: o segundo vira ocorrência para devolver.
  const id1 = idPagamento();
  await pagamentoSimulado({ id: id1, pedidoId: pedido.id, valor: 129.9 });
  await notificarPagamento(page.request, id1);
  await expect.poll(() => statusDo(pedido.id)).toBe("PAGO");
  const id2 = idPagamento();
  await pagamentoSimulado({ id: id2, pedidoId: pedido.id, valor: 129.9 });
  await notificarPagamento(page.request, id2);
  await expect
    .poll(async () => (await sql(`SELECT tipo FROM ocorrencias_pagamento WHERE referencia = $1`, [id2]))[0]?.tipo)
    .toBe("PAGAMENTO_DUPLICADO");

  // Valor errado também vira ocorrência (e não libera).
  const outro = await cursoPago(30_000);
  const pedido2 = await pedidoAberto(email, outro.id, 30_000);
  const idBarato = idPagamento();
  await pagamentoSimulado({ id: idBarato, pedidoId: pedido2.id, valor: 1 });
  await notificarPagamento(page.request, idBarato);
  await expect
    .poll(async () => (await sql(`SELECT tipo FROM ocorrencias_pagamento WHERE referencia = $1`, [idBarato]))[0]?.tipo)
    .toBe("VALOR_DIVERGENTE");
  expect(await statusDo(pedido2.id)).toBe("PENDENTE");

  // O admin vê as ocorrências em Pedidos e marca como resolvidas.
  await tornarAdmin(email);
  await page.goto("/admin/financeiro/pedidos");
  await expect(page.getByRole("heading", { name: /Ocorrências para resolver/ })).toBeVisible();
  await expect(page.getByText(`Pago duas vezes (devolver um) · pedido ${pedido.numero}`)).toBeVisible();
  await expect(page.getByText(`Valor diferente do pedido · pedido ${pedido2.numero}`)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("listitem")
    .filter({ hasText: `Pago duas vezes (devolver um) · pedido ${pedido.numero}` })
    .getByRole("button", { name: "Marcar como resolvida" })
    .click();
  await expect(page.getByText(`Pago duas vezes (devolver um) · pedido ${pedido.numero}`)).toBeHidden();
  expect(
    (await sql(`SELECT "resolvidaEm" FROM ocorrencias_pagamento WHERE referencia = $1`, [id2]))[0].resolvidaEm,
  ).not.toBeNull();
});

test("números reais do pagamento: taxa, líquido e liberação gravados; contestação marcada", async ({ page }) => {
  const email = await novoAluno(page, "Lia");
  const curso = await cursoPago();
  const pedido = await pedidoAberto(email, curso.id);
  const id = idPagamento();
  // O simulado devolve, como a API real: tarifa de 4,99% do vendedor, líquido e datas.
  await pagamentoSimulado({ id, pedidoId: pedido.id, valor: 129.9 });
  await notificarPagamento(page.request, id);
  await expect.poll(() => statusDo(pedido.id)).toBe("PAGO");
  const [p] = await sql(
    `SELECT "mpTaxaCentavos", "mpLiquidoCentavos", "mpAprovadoEm", "mpLiberacaoEm" FROM pedidos WHERE id = $1`,
    [pedido.id],
  );
  expect(p.mpTaxaCentavos).toBe(648);
  expect(p.mpLiquidoCentavos).toBe(12_342);
  expect(p.mpAprovadoEm).not.toBeNull();
  expect(new Date(p.mpLiberacaoEm).getTime()).toBeGreaterThan(Date.now());

  // Contestação no cartão: estorna e fica marcada como contestação (não devolução).
  await pagamentoSimulado({ id, pedidoId: pedido.id, valor: 129.9, status: "charged_back" });
  await notificarPagamento(page.request, id);
  await expect.poll(() => statusDo(pedido.id)).toBe("ESTORNADO");
  expect((await sql(`SELECT "estornoTipo" FROM pedidos WHERE id = $1`, [pedido.id]))[0].estornoTipo).toBe(
    "contestacao",
  );
});

test("checkout vencido ganha link novo; autorização vencida não cai em outra conta", async ({ page }) => {
  const email = await novoAluno(page, "Rui");
  const curso = await cursoPago();
  const pedido = await pedidoAberto(email, curso.id);
  // Link de pagamento que já venceu (preferência de ontem, na conta de hoje).
  await sql(
    `UPDATE pedidos SET "mpPreferenciaId" = 'pref-velha', "mpLinkPagamento" = $2,
       "mpPreferenciaExpiraEm" = now() - interval '1 hour', "mpContaId" = '987654321' WHERE id = $1`,
    [pedido.id, `${URL_MP}/checkout?pref=pref-velha`],
  );
  await page.goto(`/cursos/pedido/${pedido.id}`);
  await page.getByRole("button", { name: "Pagar agora" }).click();
  await expect(page.getByRole("heading", { name: "Checkout simulado" })).toBeVisible();
  const [depois] = await sql(`SELECT "mpPreferenciaId", "mpPreferenciaExpiraEm" FROM pedidos WHERE id = $1`, [
    pedido.id,
  ]);
  expect(depois.mpPreferenciaId).not.toBe("pref-velha");
  expect(new Date(depois.mpPreferenciaExpiraEm).getTime()).toBeGreaterThan(Date.now());

  // Conta conectada com a autorização vencida e sem como renovar: o pagamento on-line
  // fica indisponível. O site NÃO passa a usar a MP_ACCESS_TOKEN (outra conta) sozinho.
  await sql(
    `INSERT INTO conexoes_pagamento (id, provedor, "contaId", "accessToken", "expiraEm", ativa, "atualizadoEm")
     VALUES (gen_random_uuid(), 'mercadopago', '444555666', 'v1.ilegivel', now() - interval '1 day', true, now())`,
  );
  await page.goto(`/cursos/pedido/${pedido.id}`);
  await expect(page.getByRole("heading", { name: /Pedido/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Pagar agora" })).toHaveCount(0);
  // A rota de notificações continua existindo (pagamentos já recebidos seguem sendo acompanhados)
  // e recusa aviso sem assinatura válida.
  expect((await page.request.post("/api/pagamentos/mercadopago?data.id=1&type=payment")).status()).toBe(401);
});
