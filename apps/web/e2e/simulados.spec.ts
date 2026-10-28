import { expect, test } from "@playwright/test";
import {
  aceitarConfirmacao,
  cadastrarEConfirmar,
  criarQuestaoPublicada,
  criarSimuladoPublicado,
  emailUnico,
  sql,
} from "./util";

// Fase 2b: o aluno fazendo um simulado. Respostas salvas a cada clique,
// gabarito só depois de finalizar, prazo controlado no servidor.

async function prepararSimulado(email: string, tempoMinutos?: number) {
  const marca = Math.random().toString(36).slice(2, 10);
  const q1 = await criarQuestaoPublicada(email, {
    enunciado: `Primeira questão do simulado (${marca})`,
    comentario: `Comentário da primeira ${marca}`,
    correta: "A",
  });
  const q2 = await criarQuestaoPublicada(email, {
    enunciado: `Segunda questão do simulado (${marca})`,
    comentario: `Comentário da segunda ${marca}`,
    correta: "D",
  });
  const titulo = `Simulado E2E ${marca}`;
  const { simuladoId } = await criarSimuladoPublicado([q1.questaoId, q2.questaoId], { titulo, tempoMinutos }, email);
  return { marca, titulo, simuladoId };
}

test("aluno faz o simulado, as respostas ficam salvas e o resultado sai por disciplina", async ({ page }) => {
  test.setTimeout(90_000);
  const email = emailUnico("simulado");
  await cadastrarEConfirmar(page, "Bruno Alves", email, "segura123");
  const { marca, titulo, simuladoId } = await prepararSimulado(email, 60);

  await page.goto("/simulados");
  await page.getByRole("link", { name: new RegExp(titulo) }).click();
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page).toHaveURL(/\/simulados\/tentativas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("timer")).toBeVisible();
  const urlTentativa = page.url();

  // Regra 2: com a prova aberta, nem comentário nem gabarito vão na página.
  const html = await (await page.request.get(urlTentativa)).text();
  expect(html).toContain(marca);
  expect(html).not.toContain(`Comentário da primeira ${marca}`);
  expect(html).not.toMatch(/"correta"/);

  // Marca a A na primeira (certa) e deixa a segunda em branco.
  await page
    .getByRole("radio", { name: /Alternativa A / })
    .first()
    .check({ force: true });
  await expect(page.getByText("Salva", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: /Alternativa A / }).first()).toBeChecked();
  await expect(page.getByText("1 de 2 respondidas")).toBeVisible();

  // Voltar à página do simulado mostra "Continuar", não abre outra tentativa.
  await page.goto(`/simulados/${simuladoId}`);
  await page.getByRole("button", { name: "Continuar simulado" }).click();
  await expect(page).toHaveURL(urlTentativa);

  aceitarConfirmacao(page);
  await page.getByRole("button", { name: "Finalizar", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(page.getByText("1 de 2", { exact: true })).toBeVisible();
  await expect(page.getByText("50%", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(`Comentário da segunda ${marca}`)).toBeVisible();
  await expect(page.getByText("Em branco", { exact: true }).last()).toBeVisible();

  // Outro aluno não vê a tentativa: 404 (regra 4).
  await page.context().clearCookies();
  await cadastrarEConfirmar(page, "Outra Pessoa", emailUnico("intruso"), "segura123");
  const resposta = await page.goto(urlTentativa);
  expect(resposta?.status()).toBe(404);
});

test("tempo esgotado: o servidor finaliza e não aceita mais respostas", async ({ page }) => {
  test.setTimeout(90_000);
  const email = emailUnico("prazo");
  await cadastrarEConfirmar(page, "Carla Dias", email, "segura123");
  const { simuladoId } = await prepararSimulado(email, 30);

  await page.goto(`/simulados/${simuladoId}`);
  await page.getByRole("button", { name: "Começar" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  const id = page.url().split("/").at(-1);

  // Simula a prova aberta com o relógio já vencido (a tela não sabe ainda).
  await sql(`UPDATE tentativas SET prazo = now() - interval '5 minutes' WHERE id = $1`, [id]);
  await page
    .getByRole("radio", { name: /Alternativa B / })
    .first()
    .check({ force: true });
  await expect(page.getByText("O tempo acabou. Seu simulado foi finalizado.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resultado" })).toBeVisible();
  await expect(page.getByText("0 de 2", { exact: true })).toBeVisible();
});
