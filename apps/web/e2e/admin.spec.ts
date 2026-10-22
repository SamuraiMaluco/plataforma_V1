import { expect, type Page, test } from "@playwright/test";
import { aceitarConfirmacao, aviso, cadastrarEConfirmar, emailUnico, tornarAdmin } from "./util";

// Área administrativa (fase 1). Roda só no computador: é onde o admin trabalha.
// Next 16 mantém a página anterior escondida no DOM (volta instantânea), por isso
// os seletores filtram só o que está visível.
test.skip(({ isMobile }) => isMobile, "painel admin é testado no computador");

// Sufixo por execução: os testes rodam várias vezes no mesmo banco de desenvolvimento.
const s = Math.random().toString(36).slice(2, 7).toUpperCase();

async function entrarComoAdmin(page: Page) {
  const email = emailUnico("admin");
  await cadastrarEConfirmar(page, "Admin Teste", email, "segura123");
  await tornarAdmin(email);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Visão geral" })).toBeVisible();
}

test("aluno recebe 404 em toda a área admin, sem ver nada dela", async ({ page }) => {
  await cadastrarEConfirmar(page, "Aluno Comum", emailUnico("aluno"), "segura123");
  await expect(page.getByRole("link", { name: "Administração" })).toHaveCount(0);

  for (const rota of [
    "/admin",
    "/admin/questoes",
    "/admin/questoes/nova",
    "/admin/disciplinas",
    "/admin/concursos",
    "/admin/importar",
    "/admin/pendentes",
  ]) {
    const resposta = await page.goto(rota);
    expect(resposta?.status(), rota).toBe(404);
    const html = (await resposta?.text()) ?? "";
    // Nem o esqueleto da área admin pode ir junto na resposta.
    expect(html, rota).not.toContain("Visão geral");
    expect(html, rota).not.toContain("Disciplinas e assuntos");
  }
});

test("visitante sem login também recebe 404 no admin", async ({ page }) => {
  const resposta = await page.goto("/admin");
  expect(resposta?.status()).toBe(404);
});

test("admin monta disciplina, assuntos, banca e órgão, cria questões e monta um simulado", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarComoAdmin(page);
  await expect(page.getByRole("link", { name: "Administração" })).toBeVisible();

  // Disciplina e árvore de assuntos.
  const disciplina = `Língua Portuguesa ${s}`;
  await page
    .getByRole("navigation", { name: "Seções da administração" })
    .getByRole("link", { name: "Disciplinas e assuntos" })
    .click();
  await page.getByLabel("Nova disciplina").filter({ visible: true }).fill(disciplina);
  await page.getByRole("button", { name: "Criar disciplina" }).click();
  await expect(page.getByRole("status").filter({ hasText: "criada" })).toBeVisible();

  // Nome repetido é recusado com mensagem clara.
  await page.getByLabel("Nova disciplina").filter({ visible: true }).fill(disciplina);
  await page.getByRole("button", { name: "Criar disciplina" }).click();
  await expect(aviso(page, "Já existe uma disciplina com esse nome.")).toBeVisible();

  await page.getByRole("link", { name: disciplina, exact: true }).click();
  await expect(page.getByRole("heading", { name: disciplina })).toBeVisible();
  await page.getByLabel("Novo assunto").filter({ visible: true }).fill("Concordância");
  await page.getByRole("button", { name: "Criar", exact: true }).click();
  await expect(page.getByText("Concordância", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Subassunto" }).first().click();
  await page.getByLabel('Subassunto de "Concordância"').filter({ visible: true }).fill("Concordância verbal");
  await page.getByRole("button", { name: "Criar", exact: true }).last().click();
  await expect(page.getByText("Concordância verbal", { exact: true })).toBeVisible();

  // Banca e órgão (estadual pede UF): etiquetas de origem da questão.
  await page.goto("/admin/bancas");
  await page.getByLabel("Sigla").filter({ visible: true }).fill(`b${s}`);
  await page.getByLabel("Nome").filter({ visible: true }).fill("Banca de Teste");
  await page.getByRole("button", { name: "Criar banca" }).click();
  await expect(page.getByRole("cell", { name: `B${s}`, exact: true })).toBeVisible();

  await page.goto("/admin/orgaos");
  await page.getByLabel("Sigla").filter({ visible: true }).fill(`TJ${s}`);
  await page.getByLabel("Nome").filter({ visible: true }).fill("Tribunal de Justiça");
  await page.getByLabel("Esfera").filter({ visible: true }).selectOption("ESTADUAL");
  await page.getByRole("button", { name: "Criar órgão" }).click();
  await expect(page.getByText("Informe a UF do órgão.")).toBeVisible();
  await page.getByLabel("UF").filter({ visible: true }).selectOption("SP");
  await page.getByRole("button", { name: "Criar órgão" }).click();
  await expect(page.getByRole("cell", { name: `TJ${s}`, exact: true })).toBeVisible();

  // Questão de múltipla escolha, publicada.
  await page.goto("/admin/questoes/nova");
  await page.getByLabel("Disciplina").filter({ visible: true }).selectOption({ label: disciplina });
  await page.getByLabel("Concordância verbal").filter({ visible: true }).check();
  await page
    .getByLabel("Banca")
    .filter({ visible: true })
    .selectOption({ label: `B${s} · Banca de Teste` });
  await page
    .getByLabel("Órgão")
    .filter({ visible: true })
    .selectOption({ label: `TJ${s}-SP · Tribunal de Justiça` });
  await page.getByLabel("Ano").filter({ visible: true }).fill("2024");
  await page
    .getByLabel("Enunciado")
    .filter({ visible: true })
    .fill("Assinale a alternativa em que a concordância verbal segue a norma-padrão.");
  const textos = [
    "Fazem dez anos que ele trabalha no órgão.",
    "Houveram muitas reclamações sobre o edital.",
    "Mais de um candidato recorreu do resultado.",
    "Devem haver vagas remanescentes.",
    "Aluga-se salas comerciais no centro.",
  ];
  for (const [i, letra] of ["A", "B", "C", "D", "E"].entries()) {
    await page
      .getByLabel(`Texto da alternativa ${letra}`)
      .filter({ visible: true })
      .fill(textos[i] ?? "");
  }

  // Publicar sem gabarito e sem comentário: o editor aponta o que falta.
  await page.getByLabel("Status").filter({ visible: true }).selectOption("PUBLICADA");
  await page.getByRole("button", { name: "Salvar e publicar" }).click();
  await expect(aviso(page, "Marque exatamente uma alternativa correta.")).toBeVisible();
  await expect(page.getByText("Para publicar, escreva o comentário do gabarito.")).toBeVisible();

  await page.getByRole("radio", { name: "C é a correta" }).check({ force: true });
  await page
    .getByLabel("Comentário do gabarito")
    .filter({ visible: true })
    .fill('Expressões como "mais de um" levam o verbo ao singular.');
  // A pré-visualização acompanha o que é digitado.
  const previa = page.getByRole("complementary", { name: "Pré-visualização" });
  await expect(previa.getByText("Mais de um candidato recorreu do resultado.")).toBeVisible();
  await expect(previa.getByText("Gabarito")).toBeVisible();
  await expect(previa.getByText(`B${s} · TJ${s}-SP · 2024`)).toBeVisible();

  await page.getByRole("button", { name: "Salvar e publicar" }).click();
  await expect(page).toHaveURL(/\/admin\/questoes\/[0-9a-f-]{36}\?salva=1$/);
  await expect(page.getByRole("status").filter({ hasText: "criada" })).toBeVisible();
  const urlPublicada = page.url().replace("?salva=1", "");

  // Trocar o gabarito de C para A numa questão já salva (nunca duas corretas no banco).
  await page.getByRole("radio", { name: "A é a correta" }).check({ force: true });
  await page.getByRole("button", { name: "Salvar e publicar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "salva" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("radio", { name: "A é a correta" })).toBeChecked();

  // Certo ou errado, como rascunho (sem comentário é permitido).
  await page.goto("/admin/questoes/nova");
  await page.getByText("Certo ou errado").click();
  await page.getByLabel("Disciplina").filter({ visible: true }).selectOption({ label: disciplina });
  await page
    .getByLabel("Item (o que o aluno julga)")
    .filter({ visible: true })
    .fill("O verbo haver, no sentido de existir, é impessoal.");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Marque se o item é certo ou errado.")).toBeVisible();
  await page.getByLabel("Certo", { exact: true }).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/questoes\/[0-9a-f-]{36}\?salva=1$/);

  // Lista com filtro por disciplina e status.
  await page.goto("/admin/questoes");
  await page.getByLabel("Disciplina").filter({ visible: true }).selectOption({ label: disciplina });
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("2 questões com estes filtros.")).toBeVisible();
  await page.getByLabel("Status").filter({ visible: true }).selectOption("PUBLICADA");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("1 questão com estes filtros.")).toBeVisible();

  // Assunto em uso não pode ser apagado.
  await page.goto("/admin/disciplinas");
  await page.getByRole("link", { name: disciplina, exact: true }).click();
  const linhaVerbal = page.getByRole("listitem").filter({ hasText: /^Concordância verbal/ });
  aceitarConfirmacao(page);
  await linhaVerbal.getByRole("button", { name: "Apagar" }).first().click();
  await expect(aviso(page, "neste assunto. Troque o assunto delas antes.")).toBeVisible();

  // Concurso: as disciplinas do edital filtram o banco.
  const concurso = `Concurso TJ ${s}`;
  await page.goto("/admin/concursos");
  await page.getByLabel("Nome do concurso").filter({ visible: true }).fill(concurso);
  await page.getByRole("button", { name: "Criar concurso" }).click();
  await expect(page.getByText("Escolha pelo menos uma disciplina.")).toBeVisible();
  await page.getByRole("checkbox", { name: disciplina }).check();
  await page.getByRole("button", { name: "Criar concurso" }).click();
  await expect(page.getByRole("heading", { name: concurso })).toBeVisible();

  // Simulado: sorteio por disciplina (só entram publicadas, então vem 1 das 2).
  await page.getByLabel("Título").filter({ visible: true }).fill("Simulado 1");
  await page.getByRole("button", { name: "Criar e montar" }).click();
  await expect(page.getByRole("heading", { name: "Simulado 1" })).toBeVisible();
  await expect(page.getByText("Simulado vazio")).toBeVisible();
  await page.getByLabel(`Quantidade de ${disciplina}`).fill("5");
  await page.getByRole("button", { name: "Sortear e adicionar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "1 questão adicionada. Faltaram:" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Questões do simulado (1)" })).toBeVisible();
  await expect(page.getByText("Já está aqui")).toBeVisible();

  await page.getByRole("button", { name: "Publicar simulado" }).click();
  await expect(page.getByRole("button", { name: "Voltar para rascunho" })).toBeVisible();

  // Publicado não fica vazio, e a questão dele não volta a rascunho.
  await page.getByRole("button", { name: "Tirar" }).click();
  await expect(aviso(page, "Simulado publicado não pode ficar vazio.")).toBeVisible();
  const urlSimulado = page.url();
  await page.goto(urlPublicada);
  await page.getByLabel("Status").filter({ visible: true }).selectOption("RASCUNHO");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByText("Está em simulado publicado.")).toBeVisible();

  // De volta a rascunho, o simulado pode ser apagado; a questão continua no banco.
  await page.goto(urlSimulado);
  await page.getByRole("button", { name: "Voltar para rascunho" }).click();
  await expect(page.getByRole("button", { name: "Publicar simulado" })).toBeVisible();
  aceitarConfirmacao(page);
  await page.getByRole("button", { name: "Apagar simulado" }).click();
  await expect(page.getByRole("heading", { name: concurso })).toBeVisible();
  await expect(page.getByText("Nenhum simulado ainda")).toBeVisible();
  await page.goto(urlPublicada);
  await expect(page.getByLabel("Enunciado").filter({ visible: true })).toHaveValue(/concordância verbal/);
});

test("admin importa questões de um JSON, sem duplicar ao reenviar", async ({ page }) => {
  test.setTimeout(120_000);
  await entrarComoAdmin(page);
  const marca = `imp${s}`.toLowerCase();
  const arquivo = {
    questoes: [
      {
        disciplina: `Direito Importado ${s}`,
        assunto: "Constituição > Direitos fundamentais",
        enunciado: `Sobre os direitos fundamentais (${marca}), assinale a correta.`,
        alternativas: ["A) Primeira", "B) Segunda", "C) Terceira", "D) Quarta"],
        gabarito: "b",
        comentario: "A segunda é a correta.",
        banca: `BI${s}`,
        ano: 2024,
      },
      {
        disciplina: `Direito Importado ${s}`,
        enunciado: `Item de certo ou errado (${marca}) sem comentário.`,
        gabarito: "Errado",
      },
      { disciplina: "X", enunciado: "Curto" },
    ],
  };
  const carregar = async () => {
    await page.goto("/admin/importar");
    await page.getByLabel("Arquivo .json").setInputFiles({
      name: "compilado.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(arquivo)),
    });
    await expect(page.getByText("Carregado: compilado.json.", { exact: false })).toBeVisible();
  };

  await carregar();
  await page.getByLabel(/^Publicadas/).check();
  await page.getByRole("button", { name: "Verificar arquivo" }).click();
  await expect(page.getByRole("heading", { name: "Prévia: nada foi gravado ainda" })).toBeVisible();
  await expect(page.getByText("1 vão como rascunho por falta de comentário ou assunto.")).toBeVisible();
  await expect(page.getByText(/Serão criados: 1 disciplinas, 2 assuntos, 1 bancas/)).toBeVisible();
  await expect(page.getByText(/Questão 3:/)).toBeVisible();
  // A prévia não gravou nada.
  await page.goto(`/admin/questoes?busca=${marca}`);
  await expect(page.getByText("0 questões com estes filtros.")).toBeVisible();

  await carregar();
  await page.getByLabel(/^Publicadas/).check();
  await page.getByRole("button", { name: "Verificar arquivo" }).click();
  await page.getByRole("button", { name: "Importar 2 questões" }).click();
  await expect(page.getByRole("heading", { name: "Importação concluída" })).toBeVisible();

  // Estão no banco: uma publicada (completa) e uma em rascunho (sem comentário).
  await page.goto(`/admin/questoes?busca=${marca}`);
  await expect(page.getByText("2 questões com estes filtros.")).toBeVisible();
  await page.goto(`/admin/questoes?busca=${marca}&status=PUBLICADA`);
  await expect(page.getByText("1 questão com estes filtros.")).toBeVisible();
  await expect(page.getByText(`BI${s} · 2024`)).toBeVisible();

  // Pendentes: a rascunho (sem comentário) não publica; com comentário, publica com um clique.
  await page.goto("/admin/pendentes");
  const lista = page.getByRole("list", { name: "Questões pendentes" });
  await lista.getByRole("link", { name: new RegExp(`certo ou errado \\(${marca}\\)`) }).click();
  // Espera a questão escolhida abrir na revisão antes de agir nela.
  await expect(
    page
      .getByRole("region", { name: "Como o aluno vai ver" })
      .getByText(`Item de certo ou errado (${marca}) sem comentário.`),
  ).toBeVisible();
  await expect(page.getByText("Falta o comentário do gabarito.")).toBeVisible();
  await expect(page.getByText("Falta o assunto.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Publicar( e ir para a próxima)?$/ })).toBeDisabled();
  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByLabel("Comentário do gabarito").filter({ visible: true }).fill("Item errado: a afirmação é falsa.");
  await page.getByRole("checkbox", { name: "Direitos fundamentais" }).filter({ visible: true }).check();
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "salva" })).toBeVisible();
  await page.goto("/admin/pendentes");
  await lista.getByRole("link", { name: new RegExp(`certo ou errado \\(${marca}\\)`) }).click();
  // Espera a questão escolhida abrir na revisão antes de agir nela.
  await expect(
    page
      .getByRole("region", { name: "Como o aluno vai ver" })
      .getByText(`Item de certo ou errado (${marca}) sem comentário.`),
  ).toBeVisible();
  await expect(page.getByText("Tem tudo o que precisa para publicar.")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Como o aluno vai ver" }).getByText("Item errado: a afirmação é falsa."),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Publicar( e ir para a próxima)?$/ }).click();
  await page.goto(`/admin/questoes?busca=${marca}&status=PUBLICADA`);
  await expect(page.getByText("2 questões com estes filtros.")).toBeVisible();

  // Reenviar o mesmo arquivo não duplica: as duas aparecem como "Já existe".
  await carregar();
  await page.getByRole("button", { name: "Verificar arquivo" }).click();
  await expect(page.getByRole("cell", { name: "Já existe", exact: true }).filter({ visible: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Importar \d/ }).filter({ visible: true })).toHaveCount(0);
});
