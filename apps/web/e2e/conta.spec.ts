import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { PASTA_EMAILS } from "../playwright.config";

// Fluxo completo de conta, do cadastro à troca de senha, num navegador real.

function emailUnico(prefixo: string) {
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@teste.local`;
}

async function linkDoEmail(para: string): Promise<string> {
  // O servidor grava o e-mail de forma assíncrona: espera ele aparecer.
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    try {
      const { texto } = JSON.parse(await readFile(path.join(PASTA_EMAILS, `${para}.json`), "utf8"));
      const link = texto.match(/https?:\/\/\S+/)?.[0];
      if (link) return link;
    } catch {
      // ainda não chegou
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Nenhum e-mail chegou para ${para}`);
}

// O Next tem um "alert" invisível próprio (anúncio de rota): filtramos pelo texto.
function aviso(page: Page, texto: string) {
  return page.getByRole("alert").filter({ hasText: texto });
}

async function cadastrarEConfirmar(page: Page, nome: string, email: string, senha: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.goto(await linkDoEmail(email));
  await expect(page).toHaveURL(/\/painel$/);
}

test("área logada exige login", async ({ page }) => {
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("cookie de sessão falso não abre o painel", async ({ page, context }) => {
  await context.addCookies([{ name: "better-auth.session_token", value: "falso.falso", url: "http://localhost:3000" }]);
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
});

test("cadastro, confirmação, sair e entrar de novo", async ({ page }) => {
  const email = emailUnico("aluno");
  await cadastrarEConfirmar(page, "Maria Souza", email, "segura123");
  await expect(page.getByRole("heading", { name: "Bom estudo, Maria" })).toBeVisible();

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

  await outro.goto(await linkDoEmail(email));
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
  await expect(aviso(page, "Este link expirou ou já foi usado. Peça um novo.")).toBeVisible();
});
