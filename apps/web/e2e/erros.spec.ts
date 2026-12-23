import { expect, test } from "./base";
import { cadastrarEConfirmar, emailUnico } from "./util";

// Telas de erro em português e mensagens honestas: sem internet é "sem
// conexão"; erro do servidor não se disfarça de falta de conexão.

test("endereço inexistente: 404 em português, fora e dentro da área logada", async ({ page }) => {
  const r = await page.goto("/pagina-que-nao-existe");
  expect(r?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver os cursos" })).toBeVisible();
  await expect(page.getByText("could not be found")).toHaveCount(0);

  await cadastrarEConfirmar(page, "Erro", emailUnico("erros"), "segura123");
  const dentro = await page.goto("/cursos/00000000-0000-7000-8000-000000000000");
  expect(dentro?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Meus cursos" })).toBeVisible();
});

test("sem internet: a mensagem diz que é conexão, não erro", async ({ page, context }) => {
  await cadastrarEConfirmar(page, "Offline", emailUnico("offline"), "segura123");
  await page.goto("/conta");
  const nome = page.getByLabel("Nome").first();
  await nome.fill("Nome Novo Offline");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Salvar nome" }).click();
  await expect(page.getByText("Sem conexão com o servidor: confira sua internet.")).toBeVisible();
  await context.setOffline(false);
});

test("verificação de saúde: banco e arquivos respondem, sem cache e sem dado sensível", async ({ request }) => {
  const r = await request.get("/api/saude");
  expect(r.status()).toBe(200);
  expect(r.headers()["cache-control"]).toContain("no-store");
  const corpo = await r.json();
  expect(corpo).toMatchObject({ ok: true, banco: true, arquivos: true });
  expect(Object.keys(corpo).sort()).toEqual(["arquivos", "banco", "commit", "ms", "ok"]);
});
