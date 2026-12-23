import type { Page } from "@playwright/test";
import { URL_E2E } from "../playwright.config";
import { expect, test } from "./base";
import {
  aceitarConfirmacao,
  cadastrarEConfirmar,
  criarQuestaoPublicada,
  emailUnico,
  linkDoEmail,
  matricular,
  sql,
  tornarAdmin,
} from "./util";

// Professores: o admin convida por e-mail, o professor cria a conta pelo link
// e entra na Área do professor (sem Financeiro/Segurança/Professores). O que
// ele cria leva o nome e a foto dele para o aluno. O admin revoga o acesso.
// Compilados: juntar questões e trazer todas para um simulado.
test.skip(({ isMobile }) => isMobile, "fluxo da equipe testado no computador");

const s = Math.random().toString(36).slice(2, 7).toUpperCase();
// PNG de 1x1 (só os bytes importam: a assinatura do começo).
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function entrar(page: Page, email: string, senha = "segura123") {
  await page.context().clearCookies();
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

test("admin convida, professor cria conta, produz com autoria e perde o acesso ao ser revogado", async ({ page }) => {
  test.setTimeout(150_000);
  // Formulário com Server Action não leva method/encType: o React já põe (e reclama no console).
  const avisosDeFormulario: string[] = [];
  page.on("console", (m) => {
    if (m.text().includes("Cannot specify a encType or method")) avisosDeFormulario.push(m.text());
  });
  await page.route(/youtube-nocookie\.com|ytimg\.com/, (r) =>
    r.fulfill({ status: 200, contentType: "text/html", body: "<html></html>" }),
  );
  const emailAdmin = emailUnico("admin-prof");
  await cadastrarEConfirmar(page, "Admin Prof", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const { disciplinaId } = await criarQuestaoPublicada(emailAdmin, {
    enunciado: "Questão para a matéria existir.",
    comentario: "c",
    correta: "A",
  });
  const [disciplina] = await sql("SELECT nome FROM disciplinas WHERE id = $1", [disciplinaId]);

  // Convite.
  const emailProf = emailUnico("prof");
  const nomeProf = `Ana Professora ${s}`;
  await page.goto("/admin/professores");
  await page.getByLabel("Nome do professor").fill(nomeProf);
  await page.getByLabel("E-mail").fill(emailProf);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByRole("status").filter({ hasText: `Convite enviado para ${emailProf}` })).toBeVisible();
  await expect(page.getByText(emailProf).first()).toBeVisible();
  const link = await linkDoEmail(emailProf, "/convite/");
  // O banco guarda só o hash do token.
  const token = link.split("/convite/")[1] as string;
  const [guardado] = await sql(`SELECT "tokenHash" FROM convites_professor WHERE email = $1`, [emailProf]);
  expect(guardado.tokenHash).not.toBe(token);

  expect(avisosDeFormulario).toEqual([]);

  // Professor cria a conta pelo link (o e-mail vem do convite).
  await page.context().clearCookies();
  // Sem JavaScript o formulário não envia nada (o React bloqueia a action): a senha
  // nunca vai para a URL por um GET. Todo <form> da página tem o bloqueio.
  const htmlConvite = await (await page.request.get(link)).text();
  const formularios = htmlConvite.match(/<form[^>]*>/g) ?? [];
  expect(formularios.length).toBeGreaterThan(0);
  for (const f of formularios) expect(f).toContain('action="javascript:throw');
  await page.goto(link);
  await expect(page.getByRole("heading", { name: "Convite para professor" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue(emailProf);
  await page.getByLabel("Crie uma senha").fill("fraca");
  await page.getByRole("button", { name: "Criar meu acesso de professor" }).click();
  await expect(page.getByText("A senha precisa de pelo menos 8 caracteres.")).toBeVisible();
  await page.getByLabel("Crie uma senha").fill("segura123");
  await page.getByLabel(/Li e aceito os/).check();
  await page.getByRole("button", { name: "Criar meu acesso de professor" }).click();
  await expect(page).toHaveURL(/\/entrar\?aviso=professor$/);
  expect(avisosDeFormulario).toEqual([]);
  await expect(page.getByText("Conta de professor criada.")).toBeVisible();
  // O link não serve duas vezes.
  await page.goto(link);
  await expect(page.getByText("Este convite já foi usado.")).toBeVisible();

  // Área do professor: conteúdo sim; dinheiro, segurança e professores não (404 de verdade).
  await entrar(page, emailProf);
  await page.getByRole("link", { name: "Área do professor" }).click();
  await expect(page.getByText("Área do professor").first()).toBeVisible();
  const abas = page.getByRole("navigation", { name: "Seções da administração" });
  await expect(abas.getByRole("link", { name: "Cursos" })).toBeVisible();
  await expect(abas.getByRole("link", { name: "Financeiro" })).toHaveCount(0);
  for (const rota of ["/admin/financeiro", "/admin/financeiro/pedidos", "/admin/seguranca", "/admin/professores"]) {
    expect((await page.goto(rota))?.status(), rota).toBe(404);
  }
  const fotoAlheia = await page.request.post(`/api/equipe/foto?usuario=nao-sou-eu`, {
    headers: { origin: URL_E2E },
    multipart: { arquivo: { name: "f.png", mimeType: "image/png", buffer: PNG } },
  });
  expect(fotoAlheia.status()).toBe(404);

  // Foto em Minha conta (SVG/HTML recusado; PNG aceito).
  await page.goto("/conta");
  const campoFoto = page.locator('input[type="file"][accept^="image"]');
  await campoFoto.setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("<svg></svg>") });
  await expect(page.getByText("Use uma foto em JPG, PNG ou WebP.")).toBeVisible();
  await campoFoto.setInputFiles({ name: "eu.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Foto salva.")).toBeVisible();

  // Cria um curso com uma aula: fica como autora.
  const curso = `Curso da Ana ${s}`;
  await page.goto("/admin/concursos");
  await page.getByLabel("Nome do curso").fill(curso);
  await page.getByRole("button", { name: "Criar curso e abrir o editor" }).click();
  await expect(page.getByRole("heading", { name: curso })).toBeVisible();
  const cursoId = page.url().match(/concursos\/([0-9a-f-]{36})/)?.[1] as string;
  await expect(page.getByText(`Autor: ${nomeProf}`)).toBeVisible();
  await page.getByLabel("Nome do módulo").fill("Introdução");
  await page.getByRole("button", { name: "Adicionar módulo" }).click();
  await page.getByRole("button", { name: "+ Adicionar aula" }).click();
  const painel = page.getByRole("dialog");
  await painel.getByLabel("Título da aula").fill("Boas-vindas");
  await painel.getByLabel("Link do vídeo no YouTube").fill("https://youtu.be/dQw4w9WgXcQ");
  await painel.getByLabel("Matéria").selectOption({ label: disciplina.nome });
  await painel.getByRole("button", { name: "Adicionar aula" }).click();
  await expect(painel.getByText("Aula “Boas-vindas” adicionada ao módulo.")).toBeVisible();
  await painel.getByRole("button", { name: "Concluir" }).click();
  aceitarConfirmacao(page);
  await page.locator("#publicacao").getByRole("button", { name: "Publicar curso" }).click();
  await expect(page.locator("#publicacao").getByText("Curso publicado")).toBeVisible();
  const [autoria] = await sql(
    `SELECT c."autorId" = u.id AS curso, a."autorId" = u.id AS aula FROM concursos c
     JOIN cursos_aulas ca ON ca."concursoId" = c.id JOIN aulas a ON a.id = ca."aulaId"
     JOIN usuarios u ON u.email = $2 WHERE c.id = $1`,
    [cursoId, emailProf],
  );
  expect(autoria).toEqual({ curso: true, aula: true });

  // Aluno vê "Por Ana", com a foto, no curso e na aula.
  const emailAluno = emailUnico("aluno-prof");
  await page.context().clearCookies();
  await cadastrarEConfirmar(page, "Aluno", emailAluno, "segura123");
  await matricular(emailAluno, cursoId);
  await page.goto(`/cursos/${cursoId}`);
  await expect(page.getByText(`Por ${nomeProf}`)).toBeVisible();
  const foto = page.locator('img[src^="/fotos/"]').first();
  await expect(foto).toBeVisible();
  const imagem = await page.request.get((await foto.getAttribute("src")) as string);
  expect(imagem.headers()["content-type"]).toBe("image/png");
  await page.locator("#aulas").getByRole("link").first().click();
  await expect(page.getByText(`Por ${nomeProf}`)).toBeVisible();
  // Foto de quem não é da equipe não existe.
  const [aluno] = await sql("SELECT id FROM usuarios WHERE email = $1", [emailAluno]);
  expect((await page.request.get(`/fotos/${aluno.id}`)).status()).toBe(404);

  // Admin revoga: a conta volta a aluno, as sessões caem, o crédito fica.
  await entrar(page, emailAdmin);
  await page.goto("/admin/professores");
  aceitarConfirmacao(page);
  await page
    .getByRole("listitem")
    .filter({ hasText: emailProf })
    .getByRole("button", { name: "Revogar acesso" })
    .click();
  await expect(page.getByText("Acesso revogado. A pessoa saiu de todas as sessões.")).toBeVisible();
  const [depois] = await sql(
    `SELECT u.papel, (SELECT count(*)::int FROM sessoes s WHERE s."userId" = u.id) AS sessoes FROM usuarios u WHERE email = $1`,
    [emailProf],
  );
  expect(depois).toEqual({ papel: "ALUNO", sessoes: 0 });
  await page.reload();
  await expect(page.getByRole("heading", { name: /Acesso revogado/ })).toBeVisible();
  await entrar(page, emailProf);
  expect((await page.goto("/admin"))?.status()).toBe(404);
  await page.goto(`/cursos/${cursoId}`);
  await expect(page).toHaveURL(/catalogo|cursos/);

  // Reativado, volta a entrar na Área do professor.
  await entrar(page, emailAdmin);
  await page.goto("/admin/professores");
  await page.getByRole("listitem").filter({ hasText: emailProf }).getByRole("button", { name: "Reativar" }).click();
  await expect(page.getByText("Acesso de professor reativado.")).toBeVisible();
  await entrar(page, emailProf);
  expect((await page.goto("/admin/concursos"))?.status()).toBe(200);
});

test("convite para quem já tem conta, link inválido e cancelado", async ({ page }) => {
  const emailAdmin = emailUnico("admin-conv");
  await cadastrarEConfirmar(page, "Admin Conv", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const emailAluno = emailUnico("aluno-vira-prof");
  // Conta de aluno que já existe.
  await page.context().clearCookies();
  await cadastrarEConfirmar(page, "Bruno Aluno", emailAluno, "segura123");

  await entrar(page, emailAdmin);
  await page.goto("/admin/professores");
  await page.getByLabel("Nome do professor").fill("Bruno");
  await page.getByLabel("E-mail").fill(emailAluno);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Convite enviado" })).toBeVisible();
  const link = await linkDoEmail(emailAluno, "/convite/");

  // Sem estar logado: pede para entrar com a conta existente.
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByText("Já existe uma conta com o e-mail")).toBeVisible();
  // Logado com outra conta: não aceita.
  await entrar(page, emailAdmin);
  await page.goto(link);
  await expect(page.getByText("mas o convite é para outro e-mail")).toBeVisible();
  // Com a conta certa: aceita e cai na Área do professor.
  await entrar(page, emailAluno);
  await page.goto(link);
  await page.getByRole("button", { name: "Aceitar e virar professor" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("Área do professor").first()).toBeVisible();

  // Link inventado e convite cancelado.
  await page.goto("/convite/token-que-nao-existe-de-jeito-nenhum");
  await expect(page.getByText("Este link de convite não existe.")).toBeVisible();
  await entrar(page, emailAdmin);
  const emailOutro = emailUnico("cancelado");
  await page.goto("/admin/professores");
  await page.getByLabel("Nome do professor").fill("Carla");
  await page.getByLabel("E-mail").fill(emailOutro);
  await page.getByRole("button", { name: "Enviar convite" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Convite enviado" })).toBeVisible();
  const linkCancelado = await linkDoEmail(emailOutro, "/convite/");
  aceitarConfirmacao(page);
  await page.getByRole("listitem").filter({ hasText: emailOutro }).getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByText("Convite cancelado")).toBeVisible();
  await page.context().clearCookies();
  await page.goto(linkCancelado);
  await expect(page.getByText("Este convite foi cancelado.")).toBeVisible();
});

test("compilados: juntar questões e trazer todas para um simulado", async ({ page }) => {
  const emailAdmin = emailUnico("admin-comp");
  await cadastrarEConfirmar(page, "Admin Comp", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const { questaoId, cursoId } = await criarQuestaoPublicada(emailAdmin, {
    enunciado: `Enunciado do compilado ${s}`,
    comentario: "c",
    correta: "A",
  });
  const [q] = await sql("SELECT numero FROM questoes WHERE id = $1", [questaoId]);

  await page.goto("/admin/questoes");
  await page.locator("summary", { hasText: `Compilados de Q ${q.numero}` }).click();
  const pop = page.locator("details[open]");
  const nome = `Português da EFOMM ${s}`;
  await pop.getByLabel("Nome do novo compilado").fill(nome);
  await pop.getByRole("button", { name: "Criar", exact: true }).click();
  await expect(page.locator("summary", { hasText: `Compilados de Q ${q.numero}` })).toContainText("✓ Em 1 compilado");
  // O compilado vira atalho de filtro.
  await page.getByRole("link", { name: new RegExp(`^${nome}`) }).click();
  await expect(page).toHaveURL(/compilado=/);
  await expect(page.getByText(`Enunciado do compilado ${s}`)).toBeVisible();
  await expect(page.getByText(/1 questões · criado por Admin Comp/)).toBeVisible();

  // Simulado: traz as questões do compilado de uma vez.
  const [simulado] = await sql(
    `INSERT INTO simulados (id, "concursoId", titulo, "atualizadoEm") VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id`,
    [cursoId, `Simulado do compilado ${s}`],
  );
  await page.goto(`/admin/concursos/${cursoId}/simulados/${simulado.id}`);
  await page.getByRole("button", { name: "Adicionar todas" }).click();
  await expect(page.getByText(`1 questão adicionada de "${nome}"`)).toBeVisible();
  await page.getByRole("button", { name: "Adicionar todas" }).click();
  await expect(page.getByText("Nenhuma questão nova")).toBeVisible();
});
