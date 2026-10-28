import { expect, test } from "@playwright/test";
import { aviso, cadastrarEConfirmar, criarQuestaoPublicada, emailUnico } from "./util";

// Menu do aluno: Início, Cursos (aulas, questões, simulados, materiais), Anotações, Desempenho e Minha conta.

test("menu: Início, Cursos, Anotações e Desempenho; questões e simulados ficam dentro de Cursos", async ({ page }) => {
  await cadastrarEConfirmar(page, "Davi Rocha", emailUnico("menu"), "segura123");
  const menu = page.getByRole("navigation", { name: "Navegação principal" }).getByRole("list");
  await expect(menu.getByRole("link")).toHaveText(["Início", "Cursos", "Anotações", "Desempenho"]);
  await menu.getByRole("link", { name: "Cursos" }).click();
  await expect(page).toHaveURL(/\/cursos$/);
  // Dentro das questões e dos simulados, o item marcado continua sendo Cursos, com volta para ele.
  for (const rota of ["/questoes", "/simulados"]) {
    await page.goto(rota);
    await expect(menu.getByRole("link", { name: "Cursos" })).toHaveAttribute("aria-current", "page");
  }
  await page.getByRole("link", { name: "← Cursos" }).click();
  await expect(page).toHaveURL(/\/cursos$/);
});

test("anotações: anotação nova salva sozinha, tem limite e é só do dono", async ({ page }) => {
  test.setTimeout(90_000);
  const email = emailUnico("notas");
  await cadastrarEConfirmar(page, "Elisa Prado", email, "segura123");
  const { disciplinaId } = await criarQuestaoPublicada(email, {
    enunciado: "Questão só para a disciplina existir.",
    comentario: "Comentário.",
    correta: "A",
  });

  await page.goto(`/anotacoes/${disciplinaId}`);
  await expect(page.getByText(/Nenhuma anotação de .* ainda/)).toBeVisible();
  await page.getByRole("button", { name: "Nova anotação" }).click();
  await expect(page).toHaveURL(/\?nota=[0-9a-f-]{36}$/);
  const urlNota = page.url();

  await page.getByLabel("Título da anotação").fill("Resumo de crase");
  const texto = page.getByLabel("Texto da anotação");
  await texto.click();
  await page.getByRole("button", { name: "Título", exact: true }).click();
  await page.keyboard.type("Regra geral");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Crase é a fusão da preposição a com o artigo a.");
  await expect(page.getByText(/^Salvo às/)).toBeVisible({ timeout: 10_000 });

  await page.reload();
  await expect(page.getByLabel("Título da anotação")).toHaveValue("Resumo de crase");
  await expect(page.getByRole("heading", { name: "Regra geral" })).toBeVisible();
  await expect(page.getByText("Crase é a fusão da preposição a com o artigo a.")).toBeVisible();
  // Tela cheia: o mesmo editor, sem perder o texto; Esc volta.
  await page.getByRole("button", { name: "Tela cheia" }).click();
  const cheia = page.getByRole("article", { name: "Anotação em tela cheia" });
  await expect(cheia).toBeVisible();
  await expect(cheia).toHaveCSS("position", "fixed");
  await page.getByLabel("Texto da anotação").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Escrito em tela cheia.");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Tela cheia" })).toBeVisible();
  await expect(page.getByText(/^Salvo às/)).toBeVisible({ timeout: 10_000 });
  await page.reload();
  await expect(page.getByText(/Escrito em tela cheia\./)).toBeVisible();
  // A escolha fica lembrada só se o aluno deixar ligada; aqui saiu, então abre normal.
  await expect(page.getByRole("article", { name: "Anotação em tela cheia" })).toHaveCount(0);

  // Anotação rápida: o contador aparece e o editor para no limite (colar texto enorme não passa).
  // Depois de recarregar, o contador já conta o texto salvo (antes mostrava 0 até digitar).
  const salvo =
    "Regra geral".length + "Crase é a fusão da preposição a com o artigo a.".length + " Escrito em tela cheia.".length;
  await expect(page.getByText(`${salvo} de 2.000 caracteres`, { exact: true })).toBeVisible();
  await page.getByLabel("Texto da anotação").click();
  await page.keyboard.press("Control+End");
  // Cola um texto enorme: o editor corta no limite em vez de aceitar tudo.
  await page.getByLabel("Texto da anotação").evaluate((el) => {
    const dados = new DataTransfer();
    dados.setData("text/plain", " x".repeat(1500));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dados, bubbles: true, cancelable: true }));
  });
  await expect(page.getByText("2.000 de 2.000 caracteres. Chegou ao limite: crie outra anotação.")).toBeVisible();
  await expect(page.getByText(/^Salvo às/)).toBeVisible({ timeout: 10_000 });

  await page.goto("/anotacoes");
  await expect(page.getByRole("link", { name: /Resumo de crase/ })).toBeVisible();

  // Outro aluno com o link: 404 (regra 4), e o texto não vai na resposta.
  await page.context().clearCookies();
  await cadastrarEConfirmar(page, "Outro Aluno", emailUnico("curioso"), "segura123");
  const resposta = await page.goto(urlNota);
  expect(resposta?.status()).toBe(404);
  expect(await resposta?.text()).not.toContain("Crase é a fusão");
});

test("desempenho começa vazio e conta a resposta dada", async ({ page }) => {
  const email = emailUnico("desempenho");
  await cadastrarEConfirmar(page, "Fábio Nunes", email, "segura123");
  await page.goto("/desempenho");
  await expect(page.getByRole("heading", { name: "Seu desempenho aparece aqui" })).toBeVisible();

  const { disciplinaId } = await criarQuestaoPublicada(email, {
    enunciado: "Questão para medir desempenho.",
    comentario: "Comentário.",
    correta: "A",
  });
  await page.goto(`/questoes?disciplina=${disciplinaId}`);
  await page.getByRole("radio", { name: /Alternativa A / }).check({ force: true });
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Você acertou.")).toBeVisible();

  await page.goto("/desempenho");
  await expect(page.getByText("100%").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Por matéria" })).toBeVisible();
  await expect(page.getByText("1 de 1")).toBeVisible();
});

test("minha conta: troca nome e senha", async ({ page }) => {
  await cadastrarEConfirmar(page, "Gabi Torres", emailUnico("conta"), "segura123");
  await page.getByRole("link", { name: "Minha conta" }).click();
  await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible();

  await page.getByLabel("Nome", { exact: true }).fill("Gabriela Torres");
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Nome atualizado." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Gabriela Torres" })).toBeVisible();

  await page.getByLabel("Senha atual").fill("errada123");
  await page.getByLabel("Nova senha", { exact: true }).fill("novasenha1");
  await page.getByLabel("Repita a nova senha").fill("novasenha1");
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(aviso(page, "A senha atual está incorreta.")).toBeVisible();

  await page.getByLabel("Senha atual").fill("segura123");
  await page.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Senha alterada." })).toBeVisible();
});

test("cabeçalhos de segurança vão em toda página", async ({ request }) => {
  const r = await request.get("/entrar");
  const csp = r.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("object-src 'none'");
  expect(r.headers()["x-frame-options"]).toBe("DENY");
});
