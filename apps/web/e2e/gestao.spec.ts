import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import { aceitarConfirmacao, cadastrarEConfirmar, criarQuestaoPublicada, emailUnico, sql, tornarAdmin } from "./util";

// Gestão do admin: abas (Banco de questões com Pendentes e Importar dentro),
// aba Simulados (criar com curso, tempo, ordem; organizar/embaralhar) e
// Financeiro (bruto, taxas, reembolsos, receita líquida, despesas, resultado operacional).
test.skip(({ isMobile }) => isMobile, "admin testado no computador");

const s = Math.random().toString(36).slice(2, 7).toUpperCase();

/** "R$ 1.234,56" / "− R$ 10,00" -> centavos. */
function centavos(texto: string): number {
  const negativo = texto.includes("−") || texto.includes("-");
  const n = Number(texto.replace(/[^\d,]/g, "").replace(",", "."));
  return Math.round(n * 100) * (negativo ? -1 : 1);
}

async function valorDoCartao(page: Page, rotulo: string) {
  const termo = page.getByRole("term").filter({ hasText: new RegExp(`^${rotulo}$`) });
  return centavos((await termo.locator("xpath=following-sibling::dd[1]").textContent()) ?? "");
}

test("abas, simulados (ordem por disciplina e embaralhada) e financeiro com despesas", async ({ page }) => {
  test.setTimeout(150_000);
  const email = emailUnico("gestao");
  await cadastrarEConfirmar(page, "Admin Gestão", email, "segura123");
  await tornarAdmin(email);

  // --- Abas -------------------------------------------------------------------
  await page.goto("/admin");
  const abas = page.getByRole("navigation", { name: "Seções da administração" });
  await expect(abas.getByRole("link")).toHaveText([
    "Visão geral",
    "Cursos",
    "Simulados",
    "Banco de questões",
    "Aulas",
    "Disciplinas e assuntos",
    "Professores",
    "Site",
    "Financeiro",
    "Segurança",
  ]);
  // Pendentes e Importar ficam dentro do Banco de questões.
  await abas.getByRole("link", { name: "Banco de questões" }).click();
  const banco = page.getByRole("navigation", { name: "Banco de questões" });
  await banco.getByRole("link", { name: "Pendentes" }).click();
  await expect(page).toHaveURL(/\/admin\/pendentes$/);
  await expect(abas.getByRole("link", { name: "Banco de questões" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("navigation", { name: "Banco de questões" }).getByRole("link", { name: "Importar" }).click();
  await expect(page).toHaveURL(/\/admin\/importar$/);

  // --- Simulados --------------------------------------------------------------
  // Curso com duas matérias, na ordem B, A do edital.
  const a = await criarQuestaoPublicada(email, {
    enunciado: `Questão da matéria A (${s}).`,
    comentario: "c",
    correta: "A",
  });
  const b = await criarQuestaoPublicada(email, {
    enunciado: `Questão da matéria B (${s}).`,
    comentario: "c",
    correta: "B",
  });
  const [curso] = await sql(
    `INSERT INTO concursos (id, nome, slug, status, "atualizadoEm") VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', now()) RETURNING id, nome`,
    [`Curso Gestão ${s}`, `curso-gestao-${s.toLowerCase()}`],
  );
  await sql(`INSERT INTO concursos_disciplinas ("concursoId", "disciplinaId", ordem) VALUES ($1, $2, 0), ($1, $3, 1)`, [
    curso.id,
    b.disciplinaId,
    a.disciplinaId,
  ]);

  await abas.getByRole("link", { name: "Simulados" }).click();
  await page.getByLabel("Curso", { exact: true }).filter({ visible: true }).selectOption({ label: curso.nome });
  await page.locator("#novo-simulado-titulo").fill(`Simulado Gestão ${s}`);
  await page.locator("#novo-simulado-tempo").fill("30");
  await page.locator("#novo-simulado-ordem").selectOption("EMBARALHADA_POR_DISCIPLINA");
  await page.getByRole("button", { name: "Criar e montar" }).click();
  await expect(page.getByRole("heading", { name: `Simulado Gestão ${s}` })).toBeVisible();
  // O montador mora no curso, mas a aba marcada é Simulados.
  await expect(abas.getByRole("link", { name: "Simulados" })).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText(/ordem para o aluno: embaralhada para cada aluno, em blocos por disciplina/),
  ).toBeVisible();

  // Adiciona primeiro a da matéria A, depois a da B.
  for (const marca of ["matéria A", "matéria B"]) {
    await page
      .getByRole("listitem")
      .filter({ hasText: `Questão da ${marca} (${s})` })
      .getByRole("button", { name: "Adicionar" })
      .click();
    await expect(page.getByRole("heading", { name: /Questões do simulado \(\d\)/ })).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "Questões do simulado (2)" })).toBeVisible();
  // "Por disciplina" segue a ordem do edital (B antes de A).
  await page.getByRole("button", { name: "Por disciplina" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Questões organizadas por disciplina." })).toBeVisible();
  const itens = page.getByRole("list", { name: "Questões do simulado" }).getByRole("listitem");
  await expect(itens.first()).toContainText(`matéria B (${s})`);
  await page.getByRole("button", { name: "Embaralhar tudo" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Questões embaralhadas." })).toBeVisible();

  await page.goto(`/admin/simulados?curso=${curso.id}`);
  await expect(page.getByRole("listitem").filter({ hasText: `Simulado Gestão ${s}` })).toContainText(
    "2 questões · 30 min · embaralhado por aluno",
  );

  // --- Financeiro ---------------------------------------------------------------
  await abas.getByRole("link", { name: "Financeiro" }).click();
  await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
  const despesasAntes = await valorDoCartao(page, "Despesas operacionais");
  await page.getByRole("navigation", { name: "Financeiro" }).getByRole("link", { name: "Despesas" }).click();
  await page.getByLabel("Descrição").filter({ visible: true }).fill(`Servidor E2E ${s}`);
  await page.getByLabel("Valor (R$)").filter({ visible: true }).fill("12,34");
  await page.getByLabel("Repete todo mês").check();
  await page.getByRole("button", { name: "Lançar despesa" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Despesa lançada." })).toBeVisible();
  const linha = page.getByRole("listitem").filter({ hasText: `Servidor E2E ${s}` });
  await expect(linha).toContainText("Mensal");
  await expect(linha).toContainText("R$ 12,34/mês");

  await page.getByRole("navigation", { name: "Financeiro" }).getByRole("link", { name: "Resumo" }).click();
  await page.getByRole("link", { name: "Este mês" }).click();
  await expect(page).toHaveURL(/periodo=mes/);
  // Receita líquida = bruto − taxas − reembolsos; resultado = líquida − despesas, sempre.
  const bruta = await valorDoCartao(page, "Faturamento bruto");
  const taxas = await valorDoCartao(page, "Taxas do Mercado Pago");
  const reembolsos = await valorDoCartao(page, "Reembolsos");
  const liquida = await valorDoCartao(page, "Receita líquida");
  expect(liquida).toBe(bruta - taxas - reembolsos);
  const despesas = await valorDoCartao(page, "Despesas operacionais");
  expect(await valorDoCartao(page, "Resultado operacional")).toBe(liquida - despesas);
  await page.getByRole("link", { name: "Últimos 12 meses" }).click();
  await expect(page).toHaveURL(/periodo=12m/);
  expect(await valorDoCartao(page, "Despesas operacionais")).toBe(despesasAntes + 1234);
  await expect(page.getByText("Ver em tabela")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Despesas por categoria" })).toBeVisible();

  // Encerrar e apagar a despesa de teste.
  await page.goto("/admin/financeiro/despesas");
  aceitarConfirmacao(page);
  await page
    .getByRole("listitem")
    .filter({ hasText: `Servidor E2E ${s}` })
    .getByRole("button", { name: "Encerrar" })
    .click();
  await expect(page.getByRole("listitem").filter({ hasText: `Servidor E2E ${s}` })).toContainText("Mensal encerrada");
  aceitarConfirmacao(page);
  await page
    .getByRole("listitem")
    .filter({ hasText: `Servidor E2E ${s}` })
    .getByRole("button", { name: "Apagar" })
    .click();
  await expect(page.getByText(`Servidor E2E ${s}`)).toHaveCount(0);
});
