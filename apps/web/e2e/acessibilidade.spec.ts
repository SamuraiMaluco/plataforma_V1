import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./base";
import { cadastrarEConfirmar, criarQuestaoPublicada, emailUnico, tornarAdmin } from "./util";

// Ciclo 7 (§44): acessibilidade automática (axe-core, regras WCAG 2.1 A e AA) nas
// telas principais do aluno, do público e do admin. Falha com problema "sério" ou
// "crítico" (contraste, rótulo faltando, botão sem nome, ARIA errado...).
// O selo de desenvolvimento do Next fica de fora (não existe em produção).

async function semProblemasGraves(page: Page, rota: string) {
  await page.goto(rota);
  await page.waitForLoadState("networkidle");
  const r = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("nextjs-portal")
    .analyze();
  const graves = r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${rota} · ${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`);
  expect(graves, graves.join("\n")).toEqual([]);
}

test.skip(({ isMobile }) => isMobile, "mesmas telas; o contraste não muda no celular");

test("telas públicas sem problema grave de acessibilidade", async ({ page }) => {
  for (const rota of ["/", "/catalogo", "/entrar", "/cadastro", "/esqueci-senha", "/termos"]) {
    await semProblemasGraves(page, rota);
  }
});

test("telas do aluno e do admin sem problema grave de acessibilidade", async ({ page }) => {
  // Muitas telas (incluindo as da Personalização do Site), cada uma compilada na primeira visita.
  test.setTimeout(180_000);
  const email = emailUnico("a11y");
  await cadastrarEConfirmar(page, "Alice", email, "segura123");
  const { cursoId } = await criarQuestaoPublicada(email, { enunciado: "Enunciado.", comentario: "C.", correta: "A" });
  for (const rota of ["/painel", "/cursos", `/cursos/${cursoId}`, "/questoes", "/anotacoes", "/desempenho", "/conta"]) {
    await semProblemasGraves(page, rota);
  }
  await tornarAdmin(email);
  for (const rota of [
    "/admin",
    "/admin/concursos",
    "/admin/questoes",
    "/admin/financeiro",
    "/admin/financeiro/pedidos",
    "/admin/financeiro/mercado-pago",
    "/admin/professores",
    "/admin/site",
    "/admin/site/identidade",
    "/admin/site/midias",
    "/admin/site/professores",
    "/admin/site/depoimentos",
    "/admin/site/historico",
  ]) {
    await semProblemasGraves(page, rota);
  }
});
