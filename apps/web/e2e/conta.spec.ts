import { URL_E2E } from "../playwright.config";
import { expect, test } from "./base";
import { aviso, cadastrarEConfirmar, emailUnico, linkDoEmail } from "./util";

// Fluxo completo de conta, do cadastro à troca de senha, num navegador real.

test("área logada exige login", async ({ page }) => {
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("cookie de sessão falso não abre o painel", async ({ page, context }) => {
  await context.addCookies([{ name: "sessao", value: "falso.falso", url: URL_E2E }]);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("cadastro valida no navegador, em português", async ({ page }) => {
  await page.goto("/cadastro");
  await page.getByLabel("E-mail").fill("nao-e-email");
  await page.getByLabel("Senha").fill("curta");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Informe seu nome.")).toBeVisible();
  await expect(page.getByText("E-mail inválido.")).toBeVisible();
  await expect(page.getByText("A senha precisa de pelo menos 8 caracteres.")).toBeVisible();
  await expect(page.getByText("Para criar a conta, aceite os Termos de uso.")).toBeVisible();
});

test("cadastro, confirmação, sair e entrar de novo", async ({ page }) => {
  const email = emailUnico("aluno");
  await cadastrarEConfirmar(page, "Maria Souza", email, "segura123");
  await page.goto("/painel");
  await expect(page.getByRole("heading", { name: "Bom estudo, Maria" })).toBeVisible();
  // Sem curso ainda: o painel leva ao catálogo.
  await expect(page.getByRole("link", { name: "Ver cursos" })).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("senha-errada1");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(aviso(page, "E-mail ou senha incorretos.")).toBeVisible();

  await page.getByLabel("Senha").fill("segura123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
});

test("não entra sem confirmar o e-mail", async ({ page }) => {
  const email = emailUnico("sem-confirmar");
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill("João");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("segura123");
  await page.getByLabel("Li e aceito os Termos de uso").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();

  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("segura123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(aviso(page, "Confirme seu e-mail")).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
});

test("recuperar senha troca a senha e derruba a sessão antiga", async ({ page, browser }) => {
  const email = emailUnico("recupera");
  await cadastrarEConfirmar(page, "Ana", email, "antiga123");

  // Outra aba/aparelho pede a troca de senha.
  const outro = await browser.newPage();
  await outro.goto("/esqueci-senha");
  await outro.getByLabel("E-mail").fill(email);
  await outro.getByRole("button", { name: "Enviar link" }).click();
  await expect(outro.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();

  await outro.goto(await linkDoEmail(email, "/redefinir-senha"));
  await expect(outro).toHaveURL(/\/redefinir-senha\?token=/);
  await outro.getByLabel("Nova senha", { exact: true }).fill("nova12345");
  await outro.getByLabel("Repita a nova senha").fill("nova12345");
  await outro.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(outro.getByRole("status").filter({ hasText: "Senha alterada" })).toBeVisible();

  // A sessão aberta antes da troca não vale mais.
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel("E-mail").fill(email);
  // Chega aqui logo após um redirecionamento: é o caso em que um clique antes do
  // JavaScript carregar mandava a senha na URL. O botão só libera quando pronto.
  await page.getByLabel("Senha").fill("nova12345");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
  await outro.close();
});

test("senha nunca aparece na URL", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill("alguem@teste.local");
  await page.getByLabel("Senha").fill("qualquer123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(aviso(page, "E-mail ou senha incorretos.")).toBeVisible();
  expect(page.url()).not.toContain("senha");
  expect(page.url()).not.toContain("qualquer123");
});

test("link de redefinição inválido mostra o caminho de volta", async ({ page }) => {
  await page.goto("/redefinir-senha?token=invalido");
  await page.getByLabel("Nova senha", { exact: true }).fill("nova12345");
  await page.getByLabel("Repita a nova senha").fill("nova12345");
  await page.getByRole("button", { name: "Salvar nova senha" }).click();
  await expect(aviso(page, "Este link expirou ou já foi usado.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Pedir um novo link" })).toBeVisible();
});
