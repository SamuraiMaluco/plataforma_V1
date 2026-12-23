import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import {
  aceitarConfirmacao,
  cadastrarEConfirmar,
  criarQuestaoPublicada,
  emailUnico,
  idPagamento,
  linkDoEmail,
  notificarPagamento,
  pagamentoSimulado,
  sql,
  tornarAdmin,
} from "./util";

// Venda de cursos: o admin cria o curso com preço e material; o visitante
// escolhe no catálogo, cria a conta já com o curso, paga pelo Mercado Pago
// (simulado) e o aluno passa a ver tudo (e só o que comprou).
test.skip(({ isMobile }) => isMobile, "fluxo completo testado no computador");

const s = Math.random().toString(36).slice(2, 7).toUpperCase();
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

async function entrar(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("segura123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

test("catálogo → cadastro com o curso → pedido → paga no Mercado Pago → aluno acessa só o que comprou", async ({
  page,
}) => {
  test.setTimeout(180_000);

  // --- Admin cria o curso -------------------------------------------------
  const emailAdmin = emailUnico("admin-cursos");
  await cadastrarEConfirmar(page, "Admin Cursos", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const marca = `crase-${s}`;
  const { disciplinaId } = await criarQuestaoPublicada(emailAdmin, {
    enunciado: `Questão do curso pago (${marca}): assinale a correta.`,
    comentario: "Comentário.",
    correta: "B",
  });
  const [disciplina] = await sql("SELECT nome FROM disciplinas WHERE id = $1", [disciplinaId]);
  // Outra matéria, de outro curso que o aluno NÃO vai comprar.
  const outra = await criarQuestaoPublicada(emailAdmin, {
    enunciado: `Questão de outro curso (${marca}), não comprado.`,
    comentario: "Comentário.",
    correta: "A",
  });

  // Curso grátis (criado no banco antes de o admin salvar pelo painel, que limpa o cache do catálogo).
  const [gratis] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "precoCentavos", "atualizadoEm")
     VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', 0, now()) RETURNING id, nome`,
    [`Curso Grátis ${s}`, `curso-gratis-${s.toLowerCase()}`],
  );
  await sql(`INSERT INTO concursos_disciplinas ("concursoId", "disciplinaId", ordem) VALUES ($1, $2, 0)`, [
    gratis.id,
    outra.disciplinaId,
  ]);

  const nome = `Curso Vendido ${s}`;
  await page.goto("/admin/concursos");
  await page.getByLabel("Nome do curso").filter({ visible: true }).fill(nome);
  await page.getByRole("button", { name: "Criar curso e abrir o editor" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  const cursoId = page.url().match(/concursos\/([0-9a-f-]{36})/)?.[1] as string;
  // Informações do curso, no próprio editor.
  await page.getByLabel("Preço (R$)").filter({ visible: true }).fill("dez reais");
  await page.getByRole("checkbox", { name: disciplina.nome }).check();
  await page.getByRole("button", { name: "Salvar informações" }).click();
  await expect(page.getByText("Preço inválido. Use o formato 49,90.")).toBeVisible();
  await page.getByLabel("Preço (R$)").filter({ visible: true }).fill("49,90");
  await page.getByLabel("Meses de acesso").filter({ visible: true }).fill("12");
  await page.getByRole("button", { name: "Salvar informações" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Curso atualizado." })).toBeVisible();
  await expect(page.getByText("R$ 49,90 · 12 meses de acesso").filter({ visible: true }).first()).toBeVisible();
  // Publica (ainda sem descrição nem aulas: o editor avisa e pede confirmação).
  aceitarConfirmacao(page);
  await page.getByRole("button", { name: "Publicar curso" }).first().click();
  await expect(page.getByRole("button", { name: "Voltar para rascunho" }).first()).toBeVisible();

  // Material em PDF do curso inteiro (arquivo que não é PDF é recusado).
  await page.locator("#material-titulo").fill("Resumo de crase");
  await expect(page.getByLabel("Onde aparece", { exact: true })).toHaveValue("");
  await page
    .getByLabel("Arquivo PDF")
    .setInputFiles({ name: "x.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") });
  await page.getByRole("button", { name: "Adicionar material" }).click();
  await expect(page.getByText("Este arquivo não é um PDF.").first()).toBeVisible();
  await page.locator("#material-titulo").fill("Resumo de crase");
  await page
    .getByLabel("Arquivo PDF")
    .setInputFiles({ name: "Resumo Crase.pdf", mimeType: "application/pdf", buffer: PDF });
  await page.getByRole("button", { name: "Adicionar material" }).click();
  await expect(page.getByText('"Resumo de crase" adicionado.')).toBeVisible();
  const [material] = await sql(`SELECT id FROM materiais WHERE "concursoId" = $1`, [cursoId]);

  // --- Visitante: catálogo → cadastro já com o curso ------------------------
  await page.context().clearCookies();
  await page.goto("/catalogo");
  const cartao = page.getByRole("article", { name: nome });
  await expect(cartao.getByText("R$ 49,90")).toBeVisible();
  await expect(cartao.getByText("12 meses de acesso")).toBeVisible();
  await expect(cartao.getByText("1 material em PDF")).toBeVisible();
  await cartao.getByRole("link", { name: "Quero este curso" }).click();
  await expect(page).toHaveURL(new RegExp(`/cadastro\\?curso=${cursoId}$`));
  await expect(page.getByLabel("Curso que você quer")).toHaveValue(cursoId);
  const emailAluno = emailUnico("comprador");
  await page.getByLabel("Nome").fill("Rita Souza");
  await page.getByLabel("E-mail").fill(emailAluno);
  await page.getByLabel("Senha").fill("segura123");
  await page.getByLabel("Li e aceito os Termos de uso").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.goto(await linkDoEmail(emailAluno));
  // Depois de confirmar, cai no catálogo com o curso escolhido em destaque.
  await expect(page).toHaveURL(new RegExp(`/cursos/catalogo\\?quero=${cursoId}$`));
  await expect(page.getByText(`Você escolheu ${nome}.`)).toBeVisible();

  // Antes de pagar: nada do curso.
  await page.goto("/questoes");
  await expect(page.getByRole("heading", { name: "As questões vêm com o seu curso" })).toBeVisible();
  await page.goto(`/cursos/${cursoId}`);
  await expect(page).toHaveURL(new RegExp(`/cursos/catalogo\\?quero=${cursoId}$`));
  expect((await page.request.get(`/cursos/material/${material.id}`)).status()).toBe(404);

  // Pedido: vai para o checkout do Mercado Pago (simulado).
  await page.getByRole("article", { name: nome }).getByRole("button", { name: "Quero este curso" }).click();
  await expect(page.getByRole("heading", { name: "Checkout simulado" })).toBeVisible();
  const [pedido] = await sql(
    `SELECT p.id, p.numero FROM pedidos p JOIN usuarios u ON u.id = p."usuarioId" WHERE u.email = $1 AND p.status = 'PENDENTE'`,
    [emailAluno],
  );
  // A preferência carrega o pedido certo e volta para a página do pedido.
  await expect(page.locator("#ref")).toHaveText(pedido.id);
  await expect(page.locator("#voltar")).toHaveText(new RegExp(`/cursos/pedido/${pedido.id}$`));

  // Desistiu de pagar agora: o cartão mostra o pedido aberto (e não deixa pedir de novo).
  await page.goto(`/cursos/catalogo?quero=${cursoId}`);
  await expect(page.getByRole("article", { name: nome }).getByText(/Pedido \d+ aguardando pagamento/)).toBeVisible();
  await expect(page.getByRole("article", { name: nome }).getByRole("button", { name: "Pagar agora" })).toBeVisible();
  await expect(page.getByRole("article", { name: nome }).getByRole("button", { name: "Quero este curso" })).toHaveCount(
    0,
  );
  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: /Pedido \d+ aguardando pagamento/ })).toBeVisible();
  await page.goto("/cursos");
  await expect(page.getByText(/R\$ 49,90 · 12 meses de acesso\. O curso é liberado/)).toBeVisible();

  // --- Paga pelo Mercado Pago: a notificação assinada libera ------------------
  const pagamento = idPagamento();
  await pagamentoSimulado({ id: pagamento, pedidoId: pedido.id, valor: 49.9 });
  expect((await notificarPagamento(page.request, pagamento)).status()).toBe(200);
  await page.goto(`/cursos/pedido/${pedido.id}`);
  await expect(page.getByRole("status").filter({ hasText: "Pagamento confirmado" })).toBeVisible();

  // No admin: pago pelo Mercado Pago, sem botão de confirmação manual.
  await entrar(page, emailAdmin);
  await page.goto("/admin/financeiro/pedidos?status=PAGO");
  await expect(page.getByRole("listitem").filter({ hasText: emailAluno })).toContainText(
    `Mercado Pago (pagamento ${pagamento})`,
  );

  // --- Aluno com o curso ----------------------------------------------------
  await entrar(page, emailAluno);
  await page.goto("/cursos");
  await expect(page.getByText(/Acesso até/)).toBeVisible();
  await page.getByRole("link", { name: "Entrar no curso" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  // Material: baixa o PDF.
  const pdf = await page.request.get(`/cursos/material/${material.id}`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  await expect(page.getByRole("link", { name: /Resumo de crase/ })).toBeVisible();
  // Questões: só as do curso que ele tem.
  await page.getByRole("link", { name: "Praticar todas as matérias do curso" }).click();
  await expect(page.getByText(`Questão do curso pago (${marca})`)).toBeVisible();
  await page.goto(`/questoes?disciplina=${outra.disciplinaId}`);
  await expect(page.getByText("Questão de outro curso")).toHaveCount(0);
  // O filtro de curso só lista o que ele tem.
  await expect(page.getByLabel("Curso")).toContainText(nome);
  await expect(page.getByLabel("Curso")).not.toContainText(`Curso E2E`);

  // Adicionar outro curso: o catálogo mostra o que ele já tem.
  await page.goto("/cursos/catalogo");
  await expect(page.getByRole("article", { name: nome }).getByText(/Você tem até/)).toBeVisible();

  // Curso grátis: entra na hora, e as questões dele passam a aparecer.
  await page.goto(`/cursos/catalogo?quero=${gratis.id}`);
  await page.getByRole("article", { name: gratis.nome }).getByRole("button", { name: "Começar grátis" }).click();
  await expect(page).toHaveURL(new RegExp(`/cursos/${gratis.id}$`));
  await page.goto(`/questoes?disciplina=${outra.disciplinaId}`);
  await expect(page.getByText(`Questão de outro curso (${marca})`)).toBeVisible();
});
