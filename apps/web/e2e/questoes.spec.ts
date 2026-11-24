import { expect, test } from "@playwright/test";
import { cadastrarEConfirmar, criarQuestaoPublicada, emailUnico } from "./util";

// Fase 2: o aluno resolvendo questões. A correção é no servidor e o gabarito
// só chega ao navegador depois da resposta.

test("visitante sem login vai para a tela de entrar", async ({ page }) => {
  await page.goto("/questoes");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("aluno responde, vê a correção e o comentário, e o histórico conta", async ({ page }) => {
  const email = emailUnico("resolve");
  await cadastrarEConfirmar(page, "Ana Lima", email, "segura123");
  const marca = Math.random().toString(36).slice(2, 10);
  const comentario = `Comentário secreto ${marca}: a B é a certa.`;
  const { disciplinaId } = await criarQuestaoPublicada(email, {
    enunciado: `Qual alternativa está correta? (${marca})`,
    comentario,
    correta: "B",
  });
  const url = `/questoes?disciplina=${disciplinaId}`;

  // Regra 2: nem o comentário nem qual é a correta vão na página antes de responder.
  const html = await (await page.request.get(url)).text();
  expect(html).toContain(marca);
  expect(html).not.toContain(comentario);
  expect(html).not.toMatch(/"correta"/);

  await page.goto(url);
  await expect(page.getByText(`Qual alternativa está correta? (${marca})`)).toBeVisible();
  await expect(page.getByText(comentario)).toHaveCount(0);

  // Responder sem escolher: avisa.
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Escolha uma alternativa.")).toBeVisible();

  await page.getByRole("radio", { name: /Alternativa C / }).check({ force: true });
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Você errou. Gabarito: B.")).toBeVisible();
  await expect(page.getByText(comentario)).toBeVisible();

  // Responder de novo, agora certo.
  await page.getByRole("button", { name: "Responder de novo" }).click();
  await page.getByRole("radio", { name: /Alternativa B / }).check({ force: true });
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Você acertou.")).toBeVisible();

  // O histórico aparece ao voltar à questão, e os filtros de situação funcionam.
  await page.goto(url);
  await expect(page.getByText("Você já respondeu 2 vezes. Na última, acertou.")).toBeVisible();
  await page.goto(`${url}&situacao=nao-resolvidas`);
  await expect(page.getByRole("heading", { name: "Você resolveu todas as questões destes filtros" })).toBeVisible();
  await page.goto(`${url}&situacao=erradas`);
  await expect(page.getByText(`Qual alternativa está correta? (${marca})`)).toBeVisible();

  // O painel mostra números de verdade.
  await page.goto("/painel");
  await expect(page.getByText("Respondidas", { exact: true })).toBeVisible();
  await expect(page.getByText("1 de 2")).toBeVisible();
});
