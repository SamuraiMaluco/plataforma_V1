import { createHash } from "node:crypto";
import type { BrowserContext, Page } from "@playwright/test";
import { URL_E2E } from "../playwright.config";
import { expect, test } from "./base";
import { aceitarConfirmacao, aviso, cadastrarEConfirmar, emailUnico, linkDoEmail, sql } from "./util";

// Segurança da conta: token da sessão só em hash, cookie, "manter conectado",
// sessões em Minha conta (inclusive tentar encerrar a sessão de outra pessoa),
// troca de senha, redefinição de uso único e troca de e-mail.
test.skip(({ isMobile }) => isMobile, "fluxos de conta testados no computador");

const sha256 = (v: string) => createHash("sha256").update(v).digest("base64url");

async function entrar(page: Page, email: string, senha: string, manter = false) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(senha);
  if (manter) await page.getByLabel(/Manter conectado/).check();
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

async function cookieSessao(contexto: BrowserContext) {
  const c = (await contexto.cookies()).find((x) => x.name === "sessao");
  if (!c) throw new Error("sem cookie de sessão");
  return c;
}

test("token da sessão só em hash no banco; cookie HttpOnly, Lax, Priority=High; manter conectado", async ({
  page,
  context,
}) => {
  const email = emailUnico("cookie");
  await cadastrarEConfirmar(page, "Cookie", email, "segura123");
  await context.clearCookies();

  // Sem "manter conectado": cookie de sessão do navegador e validade curta no servidor.
  const resposta = page.waitForResponse((r) => r.url().includes("/api/auth/sign-in/email"));
  await entrar(page, email, "segura123");
  const setCookie = (await (await resposta).headersArray()).filter((h) => h.name.toLowerCase() === "set-cookie");
  expect(setCookie.find((h) => h.value.startsWith("sessao="))?.value).toMatch(/Priority=High/);
  const normal = await cookieSessao(context);
  expect(normal.httpOnly).toBe(true);
  expect(normal.sameSite).toBe("Lax");
  expect(normal.expires).toBe(-1);

  const token = decodeURIComponent(normal.value).split(".")[0] as string;
  expect(Buffer.from(token, "base64url")).toHaveLength(32);
  const [usuario] = await sql("SELECT id FROM usuarios WHERE email = $1", [email]);
  const linhas = await sql(
    `SELECT token, EXTRACT(EPOCH FROM ("expiresAt" - "createdAt")) / 86400 AS dias, "ipAddress", "userAgent" FROM sessoes WHERE "userId" = $1`,
    [usuario.id],
  );
  // O banco não tem o token, só o SHA-256 dele; nem IP, nem User-Agent inteiro.
  expect(linhas.map((l) => l.token)).not.toContain(token);
  const atual = linhas.find((l) => l.token === sha256(token));
  expect(atual).toBeTruthy();
  expect(atual.ipAddress).toBeNull();
  expect(atual.userAgent).toMatch(/^[\w ]+ · \w+$/);
  expect(Number(atual.dias)).toBeCloseTo(7, 1);

  // Com "manter conectado": cookie persistente.
  await context.clearCookies();
  await entrar(page, email, "segura123", true);
  const mantido = await cookieSessao(context);
  expect((mantido.expires * 1000 - Date.now()) / 86_400_000).toBeGreaterThan(80);
});

test("sessões em Minha conta: encerra outra, não encerra a de outra pessoa, sai das outras", async ({ browser }) => {
  const emailA = emailUnico("sessoes-a");
  const emailB = emailUnico("sessoes-b");
  const a = await browser.newPage();
  await cadastrarEConfirmar(a, "Alice", emailA, "segura123");
  const b1 = await browser.newPage();
  await cadastrarEConfirmar(b1, "Bruno", emailB, "segura123");
  const b2 = await browser.newPage();
  await entrar(b2, emailB, "segura123");

  await b1.goto("/conta");
  const lista = b1.getByRole("list", { name: "Sessões abertas" });
  await expect(lista.getByRole("listitem")).toHaveCount(2);
  await expect(lista.getByRole("listitem").first()).toContainText("Esta sessão");

  // IDOR: troca o id da sessão no pedido pelo id de uma sessão da Alice.
  const [sessaoAlice] = await sql(
    `SELECT s.id FROM sessoes s JOIN usuarios u ON u.id = s."userId" WHERE u.email = $1`,
    [emailA],
  );
  const [outraDoBruno] = await sql(
    `SELECT s.id FROM sessoes s JOIN usuarios u ON u.id = s."userId" WHERE u.email = $1 ORDER BY s."createdAt" DESC LIMIT 1`,
    [emailB],
  );
  await b1.route("**/conta", async (rota) => {
    const corpo = rota.request().postData();
    if (rota.request().method() === "POST" && corpo?.includes(outraDoBruno.id)) {
      await rota.continue({ postData: corpo.replaceAll(outraDoBruno.id, sessaoAlice.id) });
    } else {
      await rota.continue();
    }
  });
  await lista.getByRole("listitem").nth(1).getByRole("button", { name: "Encerrar" }).click();
  await expect(aviso(b1, "Essa sessão já tinha sido encerrada.")).toBeVisible();
  expect(await sql("SELECT id FROM sessoes WHERE id = $1", [sessaoAlice.id])).toHaveLength(1);
  await a.goto("/painel");
  await expect(a).toHaveURL(/\/painel$/);
  await b1.unroute("**/conta");

  // Sem a troca, encerra de verdade a outra sessão do Bruno.
  await b1.reload();
  await b1
    .getByRole("list", { name: "Sessões abertas" })
    .getByRole("listitem")
    .nth(1)
    .getByRole("button", { name: "Encerrar" })
    .click();
  await expect(b1.getByRole("status").filter({ hasText: "Sessão encerrada." })).toBeVisible();
  await b2.goto("/painel");
  await expect(b2).toHaveURL(/\/entrar$/);

  // "Encerrar as outras": a de agora continua.
  await entrar(b2, emailB, "segura123");
  await b1.reload();
  await b1.getByRole("button", { name: "Encerrar as outras sessões" }).click();
  await expect(b1.getByRole("status").filter({ hasText: "1 sessão encerrada." })).toBeVisible();
  await b2.goto("/painel");
  await expect(b2).toHaveURL(/\/entrar$/);
  await b1.goto("/painel");
  await expect(b1).toHaveURL(/\/painel$/);

  // Sair de todos: esta também cai.
  await b1.goto("/conta");
  aceitarConfirmacao(b1);
  await b1.getByRole("button", { name: "Sair de todos os aparelhos" }).click();
  await expect(b1).toHaveURL(/\/entrar\?aviso=sessoes$/);
  await b1.goto("/painel");
  await expect(b1).toHaveURL(/\/entrar$/);
  for (const p of [a, b1, b2]) await p.close();
});

test("troca de senha: confere a atual, recusa a mesma, derruba tudo e pede login", async ({ page, browser }) => {
  const email = emailUnico("troca-senha");
  await cadastrarEConfirmar(page, "Carla", email, "segura123");
  const outro = await browser.newPage();
  await entrar(outro, email, "segura123");

  await page.goto("/conta");
  const form = page.locator("form").filter({ has: page.getByLabel("Repita a nova senha") });
  await form.getByLabel("Senha atual").fill("errada123");
  await form.getByLabel("Nova senha", { exact: true }).fill("outra12345");
  await form.getByLabel("Repita a nova senha").fill("outra12345");
  await form.getByRole("button", { name: "Alterar senha" }).click();
  await expect(form.getByText("A senha atual está incorreta.")).toBeVisible();

  await form.getByLabel("Senha atual").fill("segura123");
  await form.getByLabel("Nova senha", { exact: true }).fill("segura123");
  await form.getByLabel("Repita a nova senha").fill("segura123");
  await form.getByRole("button", { name: "Alterar senha" }).click();
  await expect(form.getByText("A nova senha precisa ser diferente da atual.")).toBeVisible();

  await form.getByLabel("Nova senha", { exact: true }).fill("outra12345");
  await form.getByLabel("Repita a nova senha").fill("outra12345");
  await form.getByRole("button", { name: "Alterar senha" }).click();
  await expect(page).toHaveURL(/\/entrar\?aviso=senha$/);
  await expect(page.getByRole("status").filter({ hasText: "Senha alterada" })).toBeVisible();

  // As duas sessões caíram.
  await outro.goto("/painel");
  await expect(outro).toHaveURL(/\/entrar$/);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);

  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill("segura123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(aviso(page, "E-mail ou senha incorretos.")).toBeVisible();
  await entrar(page, email, "outra12345");
  await outro.close();
});

test("redefinição: resposta neutra, link novo mata o antigo, uso único", async ({ page }) => {
  const email = emailUnico("reset");
  await cadastrarEConfirmar(page, "Davi", email, "segura123");
  await page.context().clearCookies();

  const pedir = async (para: string) => {
    await page.goto("/esqueci-senha");
    await page.getByLabel("E-mail").fill(para);
    await page.getByRole("button", { name: "Enviar link" }).click();
    await expect(page.getByText("Se existir uma conta com esse e-mail, enviaremos instruções")).toBeVisible();
  };
  // Mesma resposta para e-mail que não existe.
  await pedir(emailUnico("ninguem"));

  await pedir(email);
  const primeiro = await linkDoEmail(email, "/redefinir-senha");
  await pedir(email);
  let segundo = primeiro;
  for (let i = 0; i < 50 && segundo === primeiro; i++) {
    segundo = await linkDoEmail(email, "/redefinir-senha");
    await page.waitForTimeout(100);
  }
  expect(segundo).not.toBe(primeiro);
  // O token não está no banco, só o hash.
  const token = new URL(segundo).searchParams.get("token") ?? "";
  expect(await sql("SELECT 1 FROM tokens_conta WHERE hash = $1", [token])).toHaveLength(0);
  expect(await sql("SELECT 1 FROM tokens_conta WHERE hash = $1", [sha256(token)])).toHaveLength(1);

  const tentar = async (link: string) => {
    await page.goto(link);
    await page.getByLabel("Nova senha", { exact: true }).fill("nova12345");
    await page.getByLabel("Repita a nova senha").fill("nova12345");
    await page.getByRole("button", { name: "Salvar nova senha" }).click();
  };
  // O primeiro link morreu quando o segundo foi pedido.
  await tentar(primeiro);
  await expect(aviso(page, "Este link expirou ou já foi usado.")).toBeVisible();
  await tentar(segundo);
  await expect(page.getByRole("status").filter({ hasText: "Senha alterada" })).toBeVisible();
  // Reusar o mesmo link não funciona.
  await tentar(segundo);
  await expect(aviso(page, "Este link expirou ou já foi usado.")).toBeVisible();
  await entrar(page, email, "nova12345");
});

test("troca de e-mail: exige a senha, confirma pelo endereço novo e derruba as sessões", async ({ page }) => {
  const email = emailUnico("troca-email");
  const novo = emailUnico("email-novo");
  await cadastrarEConfirmar(page, "Eva", email, "segura123");

  await page.goto("/conta");
  const form = page.locator("form").filter({ has: page.getByLabel("Novo e-mail") });
  await form.getByLabel("Novo e-mail").fill(novo);
  await form.getByLabel("Senha atual").fill("errada123");
  await form.getByRole("button", { name: "Trocar e-mail" }).click();
  await expect(form.getByText("A senha atual está incorreta.")).toBeVisible();

  await form.getByLabel("Senha atual").fill("segura123");
  await form.getByRole("button", { name: "Trocar e-mail" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Enviamos um link de confirmação" })).toBeVisible();
  // Nada muda antes da confirmação.
  expect(await sql("SELECT 1 FROM usuarios WHERE email = $1", [email])).toHaveLength(1);

  await page.goto(await linkDoEmail(novo));
  await page.getByRole("button", { name: "Confirmar novo e-mail" }).click();
  await expect(page.getByRole("status").filter({ hasText: "E-mail alterado" })).toBeVisible();
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar$/);
  await entrar(page, novo, "segura123");
  const [evento] = await sql(
    `SELECT e.tipo FROM eventos_seguranca e JOIN usuarios u ON u.id = e."usuarioId" WHERE u.email = $1 AND e.tipo = 'EMAIL_ALTERADO'`,
    [novo],
  );
  expect(evento?.tipo).toBe("EMAIL_ALTERADO");
});

test("área de segurança do admin é 404 para aluno", async ({ page }) => {
  await cadastrarEConfirmar(page, "Fábio", emailUnico("nao-admin"), "segura123");
  const r = await page.goto("/admin/seguranca");
  expect(r?.status()).toBe(404);
});

test("termos: cadastro sem aceite é recusado no servidor; versão nova pede aceite de novo", async ({
  page,
  request,
}) => {
  // Direto na API, sem a caixa marcada.
  const email = emailUnico("sem-aceite");
  const r = await request.post("/api/auth/sign-up/email", {
    headers: { origin: URL_E2E },
    data: { name: "Sem Aceite", email, password: "segura123" },
  });
  expect(r.status()).toBe(400);
  expect(await sql("SELECT 1 FROM usuarios WHERE email = $1", [email])).toHaveLength(0);

  // Com aceite, a versão e a data ficam gravadas.
  const comAceite = emailUnico("com-aceite");
  await cadastrarEConfirmar(page, "Gil", comAceite, "segura123");
  const [u] = await sql(`SELECT "termosVersaoAceita", "termosAceitosEm" FROM usuarios WHERE email = $1`, [comAceite]);
  expect(u.termosVersaoAceita).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(u.termosAceitosEm).not.toBeNull();

  // Termos mudaram (simulado zerando o aceite): a área logada pede a confirmação.
  await sql(`UPDATE usuarios SET "termosVersaoAceita" = '2000-01-01' WHERE email = $1`, [comAceite]);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/aceitar-termos$/);
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(aviso(page, "Para continuar, aceite os Termos de uso.")).toBeVisible();
  await page.getByLabel("Li e aceito os Termos de uso").check();
  await page.getByRole("button", { name: "Continuar" }).click();
  await expect(page).toHaveURL(/\/painel$/);

  for (const rota of ["/termos", "/privacidade", "/cookies"]) {
    const resposta = await page.goto(rota);
    expect(resposta?.status()).toBe(200);
  }
});

test("Google: vínculo exige senha; nunca remove o último jeito de entrar; erro de conta existente explicado", async ({
  page,
}) => {
  const email = emailUnico("google");
  await cadastrarEConfirmar(page, "Hugo", email, "segura123");

  // Chamar o vínculo direto, sem ter confirmado a senha, é recusado no servidor.
  const r = await page.request.post("/api/auth/link-social", {
    headers: { origin: URL_E2E },
    data: { provider: "google", callbackURL: "/conta" },
  });
  expect(r.status()).toBe(403);
  expect((await r.json()).code).toBe("CONFIRME_A_SENHA");

  // Conta com Google vinculado (simulado no banco) e com senha: pode desconectar.
  const [u] = await sql("SELECT id FROM usuarios WHERE email = $1", [email]);
  await sql(
    `INSERT INTO contas (id, "accountId", "providerId", "userId", "emailVinculo", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, 'google', $2, $3, now(), now())`,
    [`sub-${u.id}`, u.id, email],
  );
  await page.goto("/conta");
  await expect(page.getByText(`Conectado como ${email}.`)).toBeVisible();
  // Sem senha (só Google), o botão some e a explicação aparece.
  await sql(`UPDATE contas SET password = NULL WHERE "userId" = $1 AND "providerId" = 'credential'`, [u.id]);
  await page.reload();
  await expect(page.getByText("O Google é o único jeito de entrar na sua conta.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Desconectar Google" })).toHaveCount(0);

  // Com senha de novo, desconecta e o evento fica registrado.
  await sql(`UPDATE contas SET password = 'x' WHERE "userId" = $1 AND "providerId" = 'credential'`, [u.id]);
  await page.reload();
  aceitarConfirmacao(page);
  await page.getByRole("button", { name: "Desconectar Google" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Google desconectado." })).toBeVisible();
  expect(await sql(`SELECT 1 FROM contas WHERE "userId" = $1 AND "providerId" = 'google'`, [u.id])).toHaveLength(0);
  expect(
    await sql(`SELECT 1 FROM eventos_seguranca WHERE "usuarioId" = $1 AND tipo = 'OAUTH_DESVINCULADO'`, [u.id]),
  ).toHaveLength(1);

  // Volta do Google com conta já existente: mensagem clara, sem vínculo automático.
  await page.context().clearCookies();
  await page.goto("/entrar?error=account_not_linked");
  await expect(aviso(page, "Já existe uma conta com esse e-mail.")).toBeVisible();
});
