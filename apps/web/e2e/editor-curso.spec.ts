import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import {
  aceitarConfirmacao,
  cadastrarEConfirmar,
  criarQuestaoPublicada,
  emailUnico,
  matricular,
  sql,
  tornarAdmin,
} from "./util";

// Editor do curso: criar o curso, montar módulos e aulas (com e sem vídeo),
// renomear no lugar, duplicar, reordenar (menu e arrastar), material no módulo,
// revisar e publicar. O aluno vê os módulos na ordem e só as aulas prontas.
test.skip(({ isMobile }) => isMobile, "fluxo do admin testado no computador");

const s = Math.random().toString(36).slice(2, 7).toUpperCase();
const PDF = Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

async function semYoutube(page: Page) {
  await page.route(/youtube-nocookie\.com|ytimg\.com/, (r) =>
    r.fulfill({ status: 200, contentType: "text/html", body: "<html><body>vídeo</body></html>" }),
  );
}

const modulo = (page: Page, n: number, titulo: string) =>
  page.getByRole("listitem", { name: `Módulo ${n}: ${titulo}` });
const aulasDo = (page: Page, n: number, titulo: string) =>
  modulo(page, n, titulo)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: /^Editar aula/ }) });

test("admin monta o curso inteiro no editor e o aluno vê os módulos", async ({ page }) => {
  test.setTimeout(150_000);
  await semYoutube(page);
  const emailAdmin = emailUnico("admin-editor");
  await cadastrarEConfirmar(page, "Admin Editor", emailAdmin, "segura123");
  await tornarAdmin(emailAdmin);
  const { disciplinaId } = await criarQuestaoPublicada(emailAdmin, {
    enunciado: "Questão para a matéria existir.",
    comentario: "Comentário.",
    correta: "A",
  });
  const [disciplina] = await sql("SELECT nome FROM disciplinas WHERE id = $1", [disciplinaId]);

  // 1. Criar: só o nome, e já cai no editor.
  const nome = `Curso de Engenharia ${s}`;
  await page.goto("/admin/concursos");
  await page.getByLabel("Nome do curso").fill(nome);
  await page.getByRole("button", { name: "Criar curso e abrir o editor" }).click();
  await expect(page.getByRole("heading", { name: nome })).toBeVisible();
  const cursoId = page.url().match(/concursos\/([0-9a-f-]{36})/)?.[1] as string;
  const etapas = page.getByRole("navigation", { name: "Etapas do curso" });
  await expect(etapas.getByText("Nenhuma aula")).toBeVisible();
  await expect(page.getByText("Comece criando o primeiro módulo")).toBeVisible();

  // 2. Módulos.
  await page.getByLabel("Nome do módulo").fill("Introdução");
  await page.getByRole("button", { name: "Adicionar módulo" }).click();
  await expect(modulo(page, 1, "Introdução")).toBeVisible();
  await page.getByLabel("Novo módulo").fill("Conteúdo avançado");
  await page.getByRole("button", { name: "Adicionar módulo" }).click();
  await expect(modulo(page, 2, "Conteúdo avançado")).toBeVisible();

  // 3. Aulas no módulo 1, pelo painel lateral. Com vídeo: pronta; sem vídeo: incompleta.
  await modulo(page, 1, "Introdução").getByRole("button", { name: "+ Adicionar aula" }).click();
  const painel = page.getByRole("dialog");
  await expect(painel.getByRole("heading", { name: "Nova aula" })).toBeVisible();
  await painel.getByLabel("Título da aula").fill("Apresentação");
  await painel.getByLabel("Link do vídeo no YouTube").fill("https://vimeo.com/1");
  await expect(painel.getByText("Link do YouTube não reconhecido.")).toBeVisible();
  await expect(painel.getByLabel(/Pronta para os alunos/)).toBeDisabled();
  await painel.getByLabel("Link do vídeo no YouTube").fill("https://youtu.be/dQw4w9WgXcQ");
  await expect(painel.getByLabel(/Pronta para os alunos/)).toBeChecked();
  await painel.getByLabel("Matéria").selectOption({ label: disciplina.nome });
  await painel.getByRole("button", { name: "Adicionar aula" }).click();
  await expect(painel.getByText("Aula “Apresentação” adicionada ao módulo.")).toBeVisible();
  // Continua no painel: dá para anexar o PDF da aula e seguir para a próxima.
  await painel.locator("#material-pdf").setInputFiles({ name: "Slides.pdf", mimeType: "application/pdf", buffer: PDF });
  await expect(painel.getByText('"Slides.pdf" enviado.')).toBeVisible();
  await painel.getByRole("button", { name: "+ Adicionar outra aula" }).click();
  await painel.getByLabel("Título da aula").fill("Conceitos fundamentais");
  await painel.getByRole("button", { name: "Adicionar aula" }).click();
  await expect(painel.getByText("Aula “Conceitos fundamentais” adicionada ao módulo.")).toBeVisible();
  await painel.getByRole("button", { name: "Concluir" }).click();
  await expect(painel).toBeHidden();

  const m1 = modulo(page, 1, "Introdução");
  await expect(
    m1.getByRole("listitem", { name: "Aula 1: Apresentação" }).getByText("Pronta", { exact: true }),
  ).toBeVisible();
  await expect(
    m1.getByRole("listitem", { name: "Aula 2: Conceitos fundamentais" }).getByText("Incompleta, sem vídeo"),
  ).toBeVisible();
  // A matéria da aula entrou sozinha no curso.
  const [materia] = await sql(`SELECT count(*)::int AS n FROM concursos_disciplinas WHERE "concursoId" = $1`, [
    cursoId,
  ]);
  expect(materia.n).toBe(1);

  // Renomear no lugar (Enter salva; Esc desiste).
  await m1.getByRole("button", { name: /^Título da aula 2: Conceitos fundamentais/ }).click();
  const campo = m1.getByLabel("Título da aula 2");
  await campo.fill("Conceitos básicos");
  await campo.press("Enter");
  await expect(m1.getByRole("listitem", { name: "Aula 2: Conceitos básicos" })).toBeVisible();
  await m1.getByRole("button", { name: /^Título da aula 2: Conceitos básicos/ }).click();
  await m1.getByLabel("Título da aula 2").fill("Não era isso");
  await m1.getByLabel("Título da aula 2").press("Escape");
  await expect(m1.getByRole("listitem", { name: "Aula 2: Conceitos básicos" })).toBeVisible();

  // Duplicar: cópia logo abaixo, como incompleta.
  await m1
    .getByRole("listitem", { name: "Aula 1: Apresentação" })
    .getByLabel("Mais ações da aula Apresentação")
    .click();
  await page.getByRole("button", { name: "Duplicar" }).click();
  await expect(m1.getByRole("listitem", { name: "Aula 2: Apresentação (cópia)" })).toBeVisible();
  await expect(aulasDo(page, 1, "Introdução")).toHaveCount(3);

  // Reordenar pelo menu: a cópia desce até passar para o módulo 2.
  for (const _ of [1, 2]) {
    await page
      .getByRole("listitem", { name: /Apresentação \(cópia\)$/ })
      .getByLabel("Mais ações da aula Apresentação (cópia)")
      .click();
    await page.getByRole("button", { name: "Descer", exact: true }).click();
    await expect(page.getByText("Ordem salva.")).toBeVisible();
  }
  await expect(
    modulo(page, 2, "Conteúdo avançado").getByRole("listitem", { name: "Aula 1: Apresentação (cópia)" }),
  ).toBeVisible();

  // Arrastar e soltar: "Conceitos básicos" vai para cima de "Apresentação".
  await m1
    .getByRole("listitem", { name: "Aula 2: Conceitos básicos" })
    .locator("[draggable=true]")
    .dragTo(m1.getByRole("listitem", { name: "Aula 1: Apresentação" }), { targetPosition: { x: 200, y: 4 } });
  await expect(m1.getByRole("listitem", { name: "Aula 1: Conceitos básicos" })).toBeVisible();
  await expect(m1.getByRole("listitem", { name: "Aula 2: Apresentação" })).toBeVisible();

  // Editar a aula incompleta: com o vídeo, fica pronta.
  await m1.getByRole("button", { name: "Editar aula Conceitos básicos" }).click();
  await painel.getByLabel("Link do vídeo no YouTube").fill("https://www.youtube.com/watch?v=aqz-KE-bpKQ");
  await painel.getByRole("button", { name: "Salvar aula" }).click();
  await expect(painel.getByText("Aula salva.")).toBeVisible();
  await painel.getByRole("button", { name: "Fechar painel" }).click();
  await expect(
    m1.getByRole("listitem", { name: "Aula 1: Conceitos básicos" }).getByText("Pronta", { exact: true }),
  ).toBeVisible();

  // Material dentro do módulo 2.
  await modulo(page, 2, "Conteúdo avançado").getByRole("button", { name: "+ Material do módulo" }).click();
  await painel.getByLabel("Título do material").fill("Lista de exercícios");
  await painel.getByLabel("Arquivo PDF").setInputFiles({ name: "Lista.pdf", mimeType: "application/pdf", buffer: PDF });
  await painel.getByRole("button", { name: "Adicionar material" }).click();
  await expect(painel.getByText('"Lista de exercícios" adicionado.')).toBeVisible();
  await painel.getByRole("button", { name: "Fechar painel" }).click();
  await expect(
    modulo(page, 2, "Conteúdo avançado").getByText("Materiais do módulo: Lista de exercícios"),
  ).toBeVisible();

  // 4. Revisão: a cópia sem pronta é pendência; publicar pede confirmação.
  const revisao = page.locator("#publicacao");
  await expect(revisao.getByText(/1 aula incompleta/)).toBeVisible();
  aceitarConfirmacao(page);
  await revisao.getByRole("button", { name: "Publicar curso" }).click();
  await expect(revisao.getByText("Curso publicado")).toBeVisible();
  await expect(etapas.getByText("Publicado")).toBeVisible();

  // Aluno: módulos na ordem, só as aulas prontas, material no módulo.
  await page.context().clearCookies();
  const emailAluno = emailUnico("aluno-editor");
  await cadastrarEConfirmar(page, "Aluno Editor", emailAluno, "segura123");
  await matricular(emailAluno, cursoId);
  await page.goto(`/cursos/${cursoId}`);
  const aulas = page.locator("#aulas");
  await expect(aulas.getByRole("heading", { level: 3 })).toHaveText(["Introdução"]);
  await expect(aulas.getByRole("link")).toHaveCount(2);
  await expect(aulas.getByRole("link").first()).toContainText("Conceitos básicos");
  await expect(aulas.getByText("Apresentação (cópia)")).toHaveCount(0);
  await expect(page.locator("#materiais").getByRole("heading", { name: "Conteúdo avançado" })).toBeVisible();
  // A aula seguinte segue a ordem do editor.
  await aulas.getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Conceitos básicos" })).toBeVisible();
});

test("editor do curso é só da administração", async ({ page }) => {
  const [curso] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "atualizadoEm")
     VALUES (gen_random_uuid(), $1, $2, 'RASCUNHO', now()) RETURNING id`,
    [`Curso Fechado ${s}`, `curso-fechado-${s.toLowerCase()}`],
  );
  await cadastrarEConfirmar(page, "Curioso", emailUnico("curioso-editor"), "segura123");
  expect((await page.goto(`/admin/concursos/${curso.id}`))?.status()).toBe(404);
  // Rascunho não existe para o aluno (a prévia é só da administração).
  expect((await page.goto(`/cursos/${curso.id}`))?.status()).toBe(404);
});
