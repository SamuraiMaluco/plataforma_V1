import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import { cadastrarEConfirmar, criarQuestaoPublicada, emailUnico, matricular, sql, tornarAdmin } from "./util";

// Aulas: admin cadastra (vídeo do YouTube + PDF) e monta o curso do concurso;
// aluno assiste com anotações ao lado, baixa o PDF e marca como assistida.
// Roda no computador (o admin trabalha lá); a tela do aluno no celular é a mesma página.
test.skip(({ isMobile }) => isMobile, "fluxo completo testado no computador");

const VIDEO = "dQw4w9WgXcQ";
const s = Math.random().toString(36).slice(2, 7).toUpperCase();
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

// O teste não depende da internet: o player do YouTube vira uma página vazia.
async function semYoutube(page: Page) {
  await page.route(/youtube-nocookie\.com|ytimg\.com/, (r) =>
    r.fulfill({ status: 200, contentType: "text/html", body: "<html><body>vídeo</body></html>" }),
  );
}

test("admin cadastra aula com PDF e monta o curso; aluno assiste, anota, baixa e marca", async ({ page }) => {
  test.setTimeout(150_000);
  await semYoutube(page);

  // --- Admin --------------------------------------------------------------
  const emailAdmin = emailUnico("admin-aulas");
  await cadastrarEConfirmar(page, "Admin Aulas", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const { disciplinaId } = await criarQuestaoPublicada(emailAdmin, {
    enunciado: "Questão para a disciplina das aulas existir.",
    comentario: "Comentário.",
    correta: "A",
  });
  const [concurso] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "atualizadoEm")
     VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', now()) RETURNING id, nome`,
    [`Concurso Aulas ${s}`, `concurso-aulas-${s.toLowerCase()}`],
  );
  await sql(`INSERT INTO concursos_disciplinas ("concursoId", "disciplinaId", ordem) VALUES ($1, $2, 0)`, [
    concurso.id,
    disciplinaId,
  ]);
  const [disciplina] = await sql("SELECT nome FROM disciplinas WHERE id = $1", [disciplinaId]);

  await page.goto("/admin/aulas");
  await page.getByRole("link", { name: "Nova aula" }).click();
  const titulo = `Crase sem mistério ${s}`;
  await page.getByLabel("Título", { exact: true }).filter({ visible: true }).fill(titulo);
  await page.getByLabel("Disciplina").filter({ visible: true }).selectOption({ label: disciplina.nome });
  // Link que não é do YouTube: avisa na hora.
  const campoVideo = page.getByLabel("Link do vídeo no YouTube").filter({ visible: true });
  await campoVideo.fill("https://vimeo.com/123");
  await expect(page.getByText("Link do YouTube não reconhecido.")).toBeVisible();
  await campoVideo.fill(`https://www.youtube.com/watch?v=${VIDEO}&t=10s`);
  const previa = page.getByRole("complementary", { name: "Prévia do vídeo" }).locator("iframe");
  await expect(previa).toHaveAttribute("src", new RegExp(`^https://www\\.youtube-nocookie\\.com/embed/${VIDEO}\\?`));
  await page.getByLabel("Duração em minutos (opcional)").filter({ visible: true }).fill("18");
  await page.getByLabel("Status").filter({ visible: true }).selectOption("PUBLICADO");
  await page.getByLabel("Descrição (opcional)").filter({ visible: true }).fill("Regra geral e casos proibidos.");
  await page.getByRole("button", { name: "Criar aula" }).click();
  await expect(page).toHaveURL(/\/admin\/aulas\/[0-9a-f-]{36}\?nova=1$/);
  const aulaId = page.url().match(/aulas\/([0-9a-f-]{36})/)?.[1] as string;

  // PDF: arquivo que não é PDF é recusado (pela assinatura, não pela extensão).
  const arquivo = page.locator("#material-pdf");
  await arquivo.setInputFiles({ name: "falso.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html>") });
  await expect(page.getByText("Este arquivo não é um PDF.")).toBeVisible();
  await arquivo.setInputFiles({ name: "Apostila Crase.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(page.getByText('"Apostila Crase.pdf" enviado.')).toBeVisible();
  await expect(page.getByRole("link", { name: "Apostila Crase.pdf" })).toBeVisible();

  // Monta o curso: um módulo e, dentro dele, a aula que já existe no banco.
  await page.goto(`/admin/concursos/${concurso.id}`);
  await page.getByLabel("Nome do módulo").fill("Módulo 1 — Crase");
  await page.getByRole("button", { name: "Adicionar módulo" }).click();
  await page.getByRole("button", { name: "+ Adicionar aula" }).click();
  const painel = page.getByRole("dialog");
  await painel.getByRole("tab", { name: "Usar aula que já existe" }).click();
  await painel.getByLabel("Buscar pelo título").fill(titulo);
  await painel.getByRole("listitem").filter({ hasText: titulo }).getByRole("button", { name: "Adicionar" }).click();
  await expect(painel.getByText(`"${titulo}" entrou no módulo.`)).toBeVisible();
  await painel.getByRole("button", { name: "Fechar painel" }).click();
  await expect(page.getByRole("listitem", { name: `Aula 1: ${titulo}` })).toBeVisible();
  // Aula num curso não pode ser apagada: o botão some da página da aula.
  await page.goto(`/admin/aulas/${aulaId}`);
  await expect(page.getByRole("link", { name: concurso.nome })).toBeVisible();
  await expect(page.getByRole("button", { name: "Apagar" })).toHaveCount(0);

  // --- Aluno --------------------------------------------------------------
  await page.context().clearCookies();
  const emailAluna = emailUnico("aluna-aulas");
  await cadastrarEConfirmar(page, "Aluna Aulas", emailAluna, "segura123");
  // Como se tivesse comprado o curso (a compra tem teste próprio em cursos.spec).
  await matricular(emailAluna, concurso.id);
  await page.goto("/painel");
  await expect(page.getByRole("link", { name: /Começar a assistir/ })).toBeVisible();
  await page
    .getByRole("navigation", { name: "Navegação principal" })
    .getByRole("link", { name: "Cursos", exact: true })
    .click();
  await expect(page.getByText("0 de 1 aula assistida").first()).toBeVisible();
  await page.getByRole("link", { name: "Entrar no curso" }).click();
  await expect(page.getByRole("heading", { name: concurso.nome })).toBeVisible();
  await page.getByRole("link", { name: /Começar pela primeira aula/ }).click();
  await expect(page.getByRole("heading", { name: titulo })).toBeVisible();
  const urlAula = page.url();

  const video = page.locator(`iframe[title="Vídeo: ${titulo}"]`);
  await expect(video).toHaveAttribute("src", new RegExp(`/embed/${VIDEO}\\?`));
  await expect(page.getByText("Regra geral e casos proibidos.")).toBeVisible();

  // Material: baixa como PDF.
  const href = (await page.getByRole("link", { name: /Baixar material/ }).getAttribute("href")) as string;
  const download = await page.request.get(href);
  expect(download.status()).toBe(200);
  expect(download.headers()["content-type"]).toBe("application/pdf");
  expect(download.headers()["content-disposition"]).toContain("attachment");
  expect((await download.body()).subarray(0, 5).toString()).toBe("%PDF-");

  // Praticar o assunto/disciplina da aula.
  await expect(page.getByRole("link", { name: /Praticar questões/ })).toHaveAttribute(
    "href",
    `/questoes?disciplina=${disciplinaId}`,
  );

  // Anotação ligada à aula, ao lado do vídeo.
  await page.getByRole("button", { name: "Nova anotação" }).click();
  await expect(page).toHaveURL(/\?nota=[0-9a-f-]{36}$/);
  const urlNota = page.url();
  await expect(page.getByLabel("Título da anotação")).toHaveValue(titulo);
  await page.getByLabel("Texto da anotação").click();
  await page.keyboard.type("Antes de palavra masculina não há crase.");
  await expect(page.getByText(/^Salvo às/)).toBeVisible({ timeout: 10_000 });

  // Anotação em tela cheia: o vídeo vira janela flutuante por cima, sem recarregar.
  await video.evaluate((el) => {
    (el as HTMLIFrameElement).dataset.marca = "mesmo-iframe";
  });
  await page.getByRole("button", { name: "Tela cheia" }).click();
  const janela = page.locator('[data-flutuando="sim"]');
  await expect(janela).toBeVisible();
  await expect(janela).toHaveCSS("position", "fixed");
  await expect(janela.locator("iframe")).toHaveAttribute("data-marca", "mesmo-iframe");
  await page.keyboard.press("Escape");
  await expect(janela).toHaveCount(0);
  await expect(video).toHaveAttribute("data-marca", "mesmo-iframe");

  // Marca como assistida: o progresso aparece em Aulas e no Desempenho.
  await page.getByRole("button", { name: "Marcar como assistida" }).click();
  await expect(page.getByRole("button", { name: "✓ Assistida" })).toHaveAttribute("aria-pressed", "true");
  await page.goto(`/cursos/${concurso.id}`);
  await expect(page.getByText("✓ Assistida")).toBeVisible();
  // Os endereços antigos de aulas levam para o curso.
  await page.goto(`/aulas/${concurso.id}`);
  await expect(page).toHaveURL(new RegExp(`/cursos/${concurso.id}$`));
  await page.goto("/desempenho");
  await expect(page.getByRole("heading", { name: "Aulas assistidas" })).toBeVisible();
  await expect(page.getByRole("meter", { name: `Aulas assistidas em ${concurso.nome}` })).toHaveAttribute(
    "aria-valuenow",
    "100",
  );
  // A anotação se localiza sozinha: aparece no curso (abrindo na própria aula), no Início e
  // em Anotações, agrupada pelo curso e com o lugar de onde veio.
  await page.goto(`/cursos/${concurso.id}`);
  const doCurso = page.getByRole("region", { name: "Minhas anotações" });
  await expect(doCurso.getByRole("link", { name: new RegExp(`aula ${titulo}`) })).toHaveAttribute(
    "href",
    new RegExp(`/cursos/${concurso.id}/aulas/${aulaId}\\?nota=`),
  );
  await page.goto("/painel");
  await expect(page.getByRole("region", { name: "Suas anotações" }).getByText(`aula ${titulo}`)).toBeVisible();
  await page.goto("/anotacoes");
  await expect(page.getByRole("heading", { name: concurso.nome })).toBeVisible();
  // A anotação também está em Anotações, na matéria, dizendo de que aula veio.
  await page.goto(urlNota.replace(/\/cursos\/.*\?/, `/anotacoes/${disciplinaId}?`));
  await expect(page.getByText(`Feita na aula ${titulo}`)).toBeVisible();
  await page.goto(`/anotacoes/${disciplinaId}`);
  await expect(page.getByRole("link", { name: titulo }).first()).toBeVisible();

  // --- Isolamento -----------------------------------------------------------
  await page.context().clearCookies();
  // Sem login, o PDF não sai: vai para o login (proxy), e a rota em si responde 404.
  const semLogin = await page.request.get(href, { maxRedirects: 0 });
  expect(semLogin.status()).toBe(307);
  expect(semLogin.headers().location).toContain("/entrar");
  expect(semLogin.headers()["content-type"] ?? "").not.toContain("pdf");
  const emailOutro = emailUnico("curioso-aulas");
  await cadastrarEConfirmar(page, "Outro Aluno", emailOutro, "segura123");
  // Sem o curso: a aula e o PDF dela não existem para ele.
  expect((await page.goto(urlAula))?.status()).toBe(404);
  expect((await page.request.get(href)).status()).toBe(404);
  // Com o curso: anotação de outra pessoa na URL dá 404, e o texto não vai na resposta.
  await matricular(emailOutro, concurso.id);
  const resposta = await page.goto(urlNota);
  expect(resposta?.status()).toBe(404);
  expect(await resposta?.text()).not.toContain("Antes de palavra masculina");
  // A aula em si abre normalmente para ele, sem anotação nenhuma.
  await page.goto(urlAula);
  await expect(page.getByRole("heading", { name: "Suas anotações desta aula" })).toBeVisible();
  await expect(page.getByLabel("Texto da anotação")).toHaveCount(0);
  // Aula que não está no curso (ou rascunho): 404.
  const fora = await page.goto(`/cursos/${concurso.id}/aulas/0199a0b0-0000-7000-8000-000000000001`);
  expect(fora?.status()).toBe(404);
  // E o envio de PDF é só do admin.
  const envio = await page.request.post(`/api/admin/aulas/${aulaId}/material`, {
    multipart: { arquivo: { name: "x.pdf", mimeType: "application/pdf", buffer: PDF } },
  });
  expect(envio.status()).toBe(404);
});
