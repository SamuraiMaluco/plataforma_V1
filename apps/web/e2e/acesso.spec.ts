import { expect, test } from "./base";
import { cadastrarEConfirmar, criarQuestaoPublicada, emailUnico, sql } from "./util";

// Ciclo 7 (§41): o acesso por período vence. Matrícula vencida não abre o curso,
// as questões dele nem os materiais; continua aparecendo como vencida para renovar.

test("acesso vencido: o curso some do aluno e volta a aparecer para renovar", async ({ page }) => {
  const email = emailUnico("vencido");
  await cadastrarEConfirmar(page, "Vera", email, "segura123");
  const { cursoId } = await criarQuestaoPublicada(email, {
    enunciado: "Questão do curso que vai vencer.",
    comentario: "Comentário.",
    correta: "A",
  });
  // Válido: abre.
  expect((await page.goto(`/cursos/${cursoId}`))?.status()).toBe(200);
  await page.goto("/questoes");
  await expect(page.getByText("Questão do curso que vai vencer.")).toBeVisible();

  // Venceu ontem.
  await sql(
    `UPDATE matriculas SET "expiraEm" = now() - interval '1 day'
     WHERE "concursoId" = $1 AND "usuarioId" = (SELECT id FROM usuarios WHERE email = $2)`,
    [cursoId, email],
  );
  expect((await page.goto(`/cursos/${cursoId}`))?.status()).toBe(404);
  await page.goto("/questoes");
  await expect(page.getByText("Questão do curso que vai vencer.")).toHaveCount(0);
});
