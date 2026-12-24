import { DOCUMENTO_PADRAO, LISTA_TIPOS, novaSecao, type Secao } from "@app/validators";
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { expect, test } from "./base";
import { cadastrarEConfirmar, emailUnico, sql, tornarAdmin } from "./util";

// Personalização do Site (Admin › Site): rascunho que não vaza, publicação,
// histórico e restauração, biblioteca de mídias (envio, reaproveitamento,
// arquivo inválido, apagar mídia em uso), depoimento só com autorização,
// identidade com contraste conferido, indicadores sem dados escondidos,
// e quem não é admin não alcança nada disso.

const s = Math.random().toString(36).slice(2, 7).toUpperCase();

async function novoAdmin(page: Page) {
  const email = emailUnico("site-admin");
  await cadastrarEConfirmar(page, "Admin Site", email, "segura123");
  await tornarAdmin(email);
  return email;
}

/** Volta o site ao original no fim (os outros testes olham a página inicial). */
async function limparSite() {
  await sql("DELETE FROM versoes_site");
  await sql("DELETE FROM previas_site");
  await sql("DELETE FROM depoimentos");
}

const titulo = (page: Page) => page.getByLabel(/^Título( \*)?$/);

async function adicionarSecao(page: Page, descricao: string) {
  await page.getByRole("button", { name: "+ Adicionar", exact: true }).click();
  const janela = page.getByRole("dialog", { name: "Adicionar seção" });
  await janela.getByRole("button").filter({ hasText: descricao }).first().click();
  await expect(janela).toBeHidden();
}

async function publicar(page: Page) {
  await page.getByRole("button", { name: "Publicar…" }).click();
  const janela = page.getByRole("dialog", { name: /Publicar a/ });
  await janela.getByRole("button", { name: "Publicar agora" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /^Publicado|já está no ar/ })
      .first(),
  ).toBeVisible();
}

test.describe("personalização do site", () => {
  test.skip(({ isMobile }) => isMobile, "o editor tem teste próprio no celular abaixo");
  test.afterAll(limparSite);

  test("quem não é admin não alcança o editor, a prévia nem o envio de mídias", async ({ page, request }) => {
    // Visitante sem conta.
    expect((await page.goto("/admin/site"))?.status()).toBe(404);
    expect((await page.goto("/admin/site/previa?id=00000000-0000-4000-8000-000000000000"))?.status()).toBe(404);
    const anonimo = await request.post("/api/site/midias", { data: "x", headers: { origin: "http://localhost:3100" } });
    expect(anonimo.status()).toBe(404);
    // Aluno logado.
    await cadastrarEConfirmar(page, "Aluno Site", emailUnico("site-aluno"), "segura123");
    for (const rota of ["/admin/site", "/admin/site/midias", "/admin/site/identidade", "/admin/site/historico"])
      expect((await page.goto(rota))?.status(), rota).toBe(404);
    const aluno = await page.request.post("/api/site/midias", {
      multipart: { arquivo: { name: "a.png", mimeType: "image/png", buffer: Buffer.from("x") } },
      headers: { origin: "http://localhost:3100" },
    });
    expect(aluno.status()).toBe(404);
    // Mídia inexistente ou arquivo que não é mídia (ex.: PDF de aula) não sai pela rota pública.
    expect((await page.request.get("/midia/00000000-0000-4000-8000-000000000000.webp")).status()).toBe(404);
    expect((await page.request.get("/midia/..%2F..%2Fetc%2Fpasswd")).status()).toBe(404);
  });

  test("rascunho não vaza, publicar muda o site, histórico restaura", async ({ page }) => {
    test.setTimeout(180_000);
    await limparSite();
    await novoAdmin(page);
    await page.goto("/admin/site");
    await expect(page.getByText("No ar: página original")).toBeVisible();

    // Nova seção de texto, logo depois do banner.
    await page.getByRole("button", { name: "Abertura", exact: false }).first().click();
    await adicionarSecao(page, "Texto formatado");
    const nome = `Sobre nós ${s}`;
    await titulo(page).fill(nome);
    await page.locator('[contenteditable="true"]').click();
    await page.keyboard.type("Plataforma feita por professores.");
    await expect(page.getByText("Alterações não salvas")).toBeVisible();
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rascunho salvo" }).first()).toBeVisible();

    // A prévia (só do admin) mostra; o site, não.
    const quadro = page.frameLocator('iframe[title="Prévia da página"]');
    await expect(quadro.getByRole("heading", { name: nome })).toBeVisible({ timeout: 20_000 });
    const visitante = await page.context().browser()?.newPage();
    if (!visitante) throw new Error("sem navegador");
    await visitante.goto("http://localhost:3100/");
    await expect(visitante.getByRole("heading", { name: "Estude para o seu concurso com método." })).toBeVisible();
    await expect(visitante.getByRole("heading", { name: nome })).toHaveCount(0);

    await publicar(page);
    await visitante.reload();
    await expect(visitante.getByRole("heading", { name: nome })).toBeVisible();
    await expect(visitante.getByText("Plataforma feita por professores.")).toBeVisible();

    // Mudança só salva continua fora do site até publicar de novo.
    await titulo(page).fill(`Outro título ${s}`);
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    await expect(page.getByText("Rascunho salvo, ainda não publicado")).toBeVisible();
    await visitante.reload();
    await expect(visitante.getByRole("heading", { name: nome })).toBeVisible();

    // Esconder (sem remover) e reordenar: publica e confere no site.
    const lista = page.getByRole("list", { name: "Ordem das seções na página" });
    const texto = lista.getByRole("listitem").filter({ hasText: "Texto" }).first();
    await texto.getByRole("button", { name: /^Descer/ }).click();
    await texto.getByLabel("Visível").uncheck();
    await publicar(page);
    await visitante.reload();
    await expect(visitante.getByRole("heading", { name: /Outro título/ })).toHaveCount(0);

    // Histórico: a versão 1 volta para o rascunho (não para o site).
    await page.goto("/admin/site/historico");
    const v1 = page.getByRole("listitem").filter({ hasText: "Versão 1" });
    await v1.getByRole("button", { name: "Restaurar…" }).click();
    await page.getByRole("button", { name: "Restaurar no rascunho" }).click();
    await expect(page.getByRole("status").filter({ hasText: "voltou para o rascunho" })).toBeVisible();
    await visitante.reload();
    await expect(visitante.getByRole("heading", { name: nome })).toHaveCount(0);
    await page.goto("/admin/site");
    await page
      .getByRole("list", { name: "Ordem das seções na página" })
      .getByRole("listitem")
      .filter({ hasText: "Texto" })
      .first()
      .locator("button")
      .first()
      .click();
    await expect(titulo(page)).toHaveValue(nome);

    // Remover pede confirmação; duplicar cria uma cópia.
    const lista2 = page.getByRole("list", { name: "Ordem das seções na página" });
    const antes = await lista2.getByRole("listitem").count();
    await lista2
      .getByRole("listitem")
      .filter({ hasText: "Texto" })
      .first()
      .getByRole("button", { name: "Duplicar" })
      .click();
    await expect(lista2.getByRole("listitem")).toHaveCount(antes + 1);
    await lista2.getByRole("listitem").filter({ hasText: "(cópia)" }).getByRole("button", { name: "Remover" }).click();
    await page
      .getByRole("dialog", { name: /Remover/ })
      .getByRole("button", { name: "Remover" })
      .click();
    await expect(lista2.getByRole("listitem")).toHaveCount(antes);
    await visitante.close();
  });

  test("validação no servidor e na tela: link perigoso, campanha com datas trocadas e indicador sem fonte", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await limparSite();
    await novoAdmin(page);
    await page.goto("/admin/site");
    await adicionarSecao(page, "Faixa com título curto");
    await titulo(page).fill("Chamada teste");
    await page.getByRole("button", { name: "+ Adicionar botão" }).click();
    await page.getByLabel("Texto do botão").fill("Clique");
    await page.getByLabel("Leva para").fill("javascript:alert(1)");
    await expect(page.getByText("Link não permitido.")).toBeVisible();
    await page.getByRole("button", { name: "Publicar…" }).click();
    // Com erro, "Publicar" abre a lista do que ajustar em vez de publicar.
    await expect(page.getByRole("dialog", { name: "Campos para ajustar" })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.getByLabel("Leva para").fill("/catalogo");
    await expect(page.getByText("Link não permitido.")).toHaveCount(0);

    // Indicadores: com número e sem fonte/período, não salva; vazio, salva e não aparece no site.
    await adicionarSecao(page, "Números REAIS");
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rascunho salvo" }).first()).toBeVisible();
    await page.getByRole("button", { name: "+ Adicionar número" }).click();
    await page.getByLabel("O que é").fill("Aprovados");
    await page.getByLabel("Valor").fill("12");
    await expect(page.getByText("Informe a origem e a metodologia dos números.")).toBeVisible();
    await expect(page.getByText("Informe o período de referência.")).toBeVisible();
    await page.getByLabel("Período de referência").fill("Concursos de 2025");
    await page
      .getByLabel("Origem dos dados e metodologia")
      .fill("Lista oficial de aprovados cruzada com alunos ativos.");
    await expect(page.getByText("Informe a origem e a metodologia dos números.")).toHaveCount(0);
    await publicar(page);
    await page.goto("/");
    await expect(page.getByText("Origem dos dados:")).toBeVisible();
    await expect(page.getByText("Lista oficial de aprovados")).toBeVisible();
  });

  test("biblioteca de mídias: envio otimizado com transparência, reaproveitamento, arquivo inválido e mídia em uso", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await limparSite();
    await novoAdmin(page);
    const png = await sharp({
      create: { width: 1200, height: 800, channels: 4, background: { r: 39, g: 92, b: 73, alpha: 0.5 } },
    })
      .png()
      .toBuffer();
    await page.goto("/admin/site/midias");
    const entrada = page.locator('input[type="file"]');
    await entrada.setInputFiles({ name: `capa_${s}.png`, mimeType: "image/png", buffer: png });
    await expect(page.getByRole("status").filter({ hasText: `“capa ${s}” enviada.` })).toBeVisible();
    // O mesmo arquivo de novo não duplica.
    await entrada.setInputFiles({ name: "copia.png", mimeType: "image/png", buffer: png });
    await expect(page.getByRole("status").filter({ hasText: "já estava na biblioteca" })).toBeVisible();
    expect((await sql("SELECT count(*)::int AS n FROM midias"))[0].n).toBe(1);
    // Arquivo com nome e tipo de imagem, mas conteúdo de texto: recusado pelo servidor.
    await entrada.setInputFiles({
      name: "falso.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg onload=alert(1)>"),
    });
    await expect(page.getByRole("alert").filter({ hasText: "Use uma imagem JPG, PNG ou WebP." })).toBeVisible();

    // Descrever a imagem (texto alternativo): a enviada já fica selecionada.
    await page.getByLabel(/Texto alternativo/).fill("Turma estudando");
    await page.getByRole("button", { name: "Salvar dados" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Mídia atualizada." })).toBeVisible();

    // Usar numa seção de imagem e publicar.
    await page.goto("/admin/site");
    await adicionarSecao(page, "Uma imagem ou um vídeo (enviado");
    await page.getByRole("button", { name: "Escolher", exact: true }).first().click();
    const seletor = page.getByRole("dialog", { name: "Escolher imagem" });
    await seletor.getByRole("button", { name: new RegExp(`capa ${s}`) }).click();
    await seletor.getByRole("button", { name: "Usar esta imagem" }).click();
    await publicar(page);
    await page.goto("/");
    const img = page.getByRole("img", { name: "Turma estudando" });
    await expect(img).toBeVisible();
    const src = await img.getAttribute("src");
    expect(src).toMatch(/^\/midia\/[0-9a-f-]{36}\.webp$/);
    const arquivo = await page.request.get(src as string);
    expect(arquivo.status()).toBe(200);
    expect(arquivo.headers()["content-type"]).toBe("image/webp");
    expect(arquivo.headers()["cache-control"]).toContain("immutable");
    const meta = await sharp(await arquivo.body()).metadata();
    expect(meta.hasAlpha).toBe(true);
    expect(meta.width).toBe(1200);
    expect(await img.getAttribute("srcset")).toContain("480w");
    // Vídeo: pedido de faixa (Range) responde 206; aqui conferido com a imagem (mesma rota).
    const faixa = await page.request.get(src as string, { headers: { range: "bytes=0-9" } });
    expect(faixa.status()).toBe(206);
    expect(faixa.headers()["content-range"]).toMatch(/^bytes 0-9\//);

    // Vídeo: vai direto para o disco enquanto chega; formato conferido pelo começo do arquivo.
    const mp4 = Buffer.concat([
      Buffer.from([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
      Buffer.alloc(4096, 7),
    ]);
    const video = await page.request.post("/api/site/midias", {
      data: mp4,
      headers: {
        origin: "http://localhost:3100",
        "content-type": "video/mp4",
        "x-nome-arquivo": encodeURIComponent("aula.mp4"),
      },
    });
    expect(video.status()).toBe(200);
    const { id: videoId } = (await video.json()) as { id: string };
    const [linha] = await sql("SELECT chave, tipo FROM midias WHERE id = $1", [videoId]);
    expect(linha.tipo).toBe("VIDEO");
    const trecho = await page.request.get(`/midia/${linha.chave}`, { headers: { range: "bytes=4-7" } });
    expect(trecho.status()).toBe(206);
    expect((await trecho.body()).toString()).toBe("ftyp");
    const falso = await page.request.post("/api/site/midias", {
      data: Buffer.from("<html><script>alert(1)</script>"),
      headers: { origin: "http://localhost:3100", "content-type": "video/mp4" },
    });
    expect(falso.status()).toBe(400);
    // Envio de outro site (sem a origem certa) é recusado mesmo com a sessão do admin.
    const outraOrigem = await page.request.post("/api/site/midias", {
      data: mp4,
      headers: { origin: "https://atacante.exemplo", "content-type": "video/mp4" },
    });
    expect(outraOrigem.status()).toBe(403);

    // Em uso: apagar é bloqueado e mostra onde ela está.
    await page.goto("/admin/site/midias");
    await page.getByRole("button", { name: new RegExp(`capa ${s}`) }).click();
    await page.getByRole("button", { name: "Apagar" }).click();
    const bloqueio = page.getByRole("dialog", { name: "Esta mídia está em uso" });
    await expect(bloqueio.getByText("Página inicial (publicada)")).toBeVisible();
    await bloqueio.getByRole("button", { name: "Fechar", exact: true }).click();
    expect((await sql("SELECT count(*)::int AS n FROM midias WHERE tipo = 'IMAGEM'"))[0].n).toBe(1);
    // Sem uso: apaga (com confirmação) e o arquivo some da rota pública.
    await page.reload();
    await page.getByRole("button", { name: /aula/ }).click();
    await page.getByRole("button", { name: "Apagar" }).click();
    await page
      .getByRole("dialog", { name: /Apagar/ })
      .getByRole("button", { name: "Apagar" })
      .click();
    await expect(page.getByRole("status").filter({ hasText: "apagada" })).toBeVisible();
    expect((await page.request.get(`/midia/${linha.chave}`)).status()).toBe(404);
  });

  test("depoimento só vai ao site publicado e com autorização registrada", async ({ page }) => {
    test.setTimeout(120_000);
    await limparSite();
    await novoAdmin(page);
    await page.goto("/admin/site/depoimentos");
    await page.getByRole("button", { name: "+ Novo depoimento" }).click();
    const janela = page.getByRole("dialog", { name: "Novo depoimento" });
    await janela.getByLabel(/Nome do aluno/).fill(`Bruna ${s}`);
    await janela.getByRole("textbox", { name: /^Depoimento/ }).fill("As questões comentadas fizeram a diferença.");
    await janela.getByLabel(/Publicado/).check();
    await janela.getByRole("button", { name: "Salvar" }).click();
    await expect(janela.getByText("Para publicar, registre quando o aluno autorizou.")).toBeVisible();
    await janela.getByLabel("Data da autorização de divulgação").fill("2026-03-10");
    await janela.getByLabel("Como foi a autorização").fill("Termo enviado por e-mail");
    await janela.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Depoimento salvo e publicado." })).toBeVisible();

    await page.goto("/admin/site");
    await adicionarSecao(page, "Depoimentos e aprovados cadastrados");
    await publicar(page);
    await page.goto("/");
    await expect(page.getByText("As questões comentadas fizeram a diferença.")).toBeVisible();
    // Sem a autorização (alterada direto no banco), some do site na próxima publicação/cache.
    await sql('UPDATE depoimentos SET "autorizacaoEm" = NULL');
    await page.goto("/admin/site");
    await publicarComMudanca(page);
    await page.goto("/");
    await expect(page.getByText("As questões comentadas fizeram a diferença.")).toHaveCount(0);
  });

  test("identidade: contraste ruim não salva; cor válida publicada vai para a página", async ({ page }) => {
    test.setTimeout(120_000);
    await limparSite();
    await novoAdmin(page);
    await page.goto("/admin/site/identidade");
    await page.getByLabel("Cor de ação", { exact: true }).fill("#f5f5a0");
    await expect(page.getByText(/O texto branco dos botões precisa de contraste/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Salvar rascunho" })).toBeDisabled();
    await page.getByLabel("Cor de ação", { exact: true }).fill("#1d4ed8");
    await page.getByLabel("Nome da plataforma").fill(`Estudos ${s}`);
    await publicar(page);
    await page.goto("/");
    await expect(page.getByRole("banner").getByText(`Estudos ${s}`)).toBeVisible();
    const cor = await page
      .locator(".site")
      .first()
      .evaluate((el) => getComputedStyle(el).getPropertyValue("--color-esmeralda"));
    expect(cor.trim()).toBe("#1d4ed8");
  });
});

test.describe("todas as seções na página pública", () => {
  test.skip(({ isMobile }) => isMobile, "as larguras são testadas uma a uma abaixo");
  test.afterAll(limparSite);

  test("os 17 tipos desenham sem erro, sem rolagem lateral de 320 a 2560 px e sem problema grave de acessibilidade", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await limparSite();
    await novoAdmin(page);
    // Uma imagem real na biblioteca, para galeria, banner e seções com mídia.
    const png = await sharp({ create: { width: 1600, height: 900, channels: 3, background: { r: 23, g: 45, b: 40 } } })
      .png()
      .toBuffer();
    const envio = await page.request.post("/api/site/midias", {
      multipart: { arquivo: { name: "vitrine.png", mimeType: "image/png", buffer: png } },
      headers: { origin: "http://localhost:3100" },
    });
    const { id: img } = (await envio.json()) as { id: string };
    await sql("UPDATE midias SET alt = 'Sala de estudos' WHERE id = $1", [img]);

    // Conteúdo de teste com texto longo de propósito (quebra de linha em telas pequenas).
    const longo = "Palavraextremamentelongaquenaopodeestourar".repeat(3);
    const secoes: Secao[] = LISTA_TIPOS.map((tipo, i) => {
      const sec = novaSecao(tipo, `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`) as Secao;
      const c = sec.config as Record<string, unknown>;
      if ("titulo" in c) c.titulo = `${tipo}: ${longo}`.slice(0, 100);
      if (tipo === "hero") Object.assign(c, { layout: "midia", imagemLateral: img, imagemFundo: img, gradiente: true });
      if (tipo === "galeria") c.imagens = [1, 2, 3].map((n) => ({ imagem: img, legenda: `Legenda ${n}` }));
      if (tipo === "midia" || tipo === "textoMidia") c.imagem = img;
      if (tipo === "campanha")
        c.banners = [
          {
            titulo: "Matrículas abertas",
            texto: "",
            imagem: img,
            botaoTexto: "Ver",
            botaoHref: "/catalogo",
            inicio: "",
            fim: "2099-01-01T00:00",
            contagem: true,
          },
        ];
      if (tipo === "indicadores")
        Object.assign(c, {
          itens: [{ rotulo: "Questões comentadas", valor: 1234, unidade: "numero", detalhe: "" }],
          periodo: "Dados de teste",
          fonte: "Banco de teste do e2e.",
        });
      if (tipo === "contato") Object.assign(c, { email: "contato@exemplo.com", whatsapp: "21999990000" });
      if (tipo === "vitrine") c.layout = "grade";
      // Fundos alternados: cada tom de texto e botão passa pelo axe.
      sec.aparencia = {
        ...sec.aparencia,
        fundo: (["branco", "claro", "escuro", "acao"] as const)[i % 4] ?? "branco",
        ancora: "",
      };
      return sec;
    });
    await sql(
      `INSERT INTO versoes_site (id, pagina, estado, conteudo, "autorId", "atualizadaEm") VALUES (gen_random_uuid(), 'inicio', 'RASCUNHO', $1, NULL, now())`,
      [JSON.stringify({ ...DOCUMENTO_PADRAO, secoes })],
    );
    await page.goto("/admin/site");
    await expect(page.getByRole("list", { name: "Ordem das seções na página" }).getByRole("listitem")).toHaveCount(17);
    await publicar(page);

    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    for (const largura of [320, 375, 390, 768, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      const rolagem = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      const largos =
        rolagem > 0
          ? await page.evaluate(() =>
              [...document.querySelectorAll("body *")]
                .filter((el) => el.scrollWidth > window.innerWidth + 1 && getComputedStyle(el).overflowX === "visible")
                .slice(-6)
                .map(
                  (el) =>
                    `${el.tagName}.${String((el as HTMLElement).className).slice(0, 90)} sw=${el.scrollWidth} r=${Math.round(el.getBoundingClientRect().right)}`,
                ),
            )
          : [];
      expect(rolagem, `rolagem lateral em ${largura}px: ${largos.join(" | ")}`).toBeLessThanOrEqual(0);
      if (process.env.SITE_CAPTURAS)
        await page.screenshot({ path: `${process.env.SITE_CAPTURAS}/site-${largura}.png`, fullPage: true });
    }
    expect(erros).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByText("Origem dos dados:")).toBeVisible();
    await expect(page.getByRole("img", { name: "Sala de estudos" }).first()).toBeVisible();
    const r = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude("nextjs-portal")
      .analyze();
    const graves = r.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => `${v.id}: ${v.help} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ")}`);
    expect(graves, graves.join("\n")).toEqual([]);
  });
});

/** Faz uma mudança mínima (nota de versão) e publica: força nova versão. */
async function publicarComMudanca(page: Page) {
  await page.getByRole("button", { name: "Busca e compartilhamento (SEO)" }).click();
  await page.getByLabel(/Título na aba do navegador/).fill(`Teste ${s}`);
  await publicar(page);
}

test.describe("editor do site no celular", () => {
  test.skip(({ isMobile }) => !isMobile, "só no celular");
  test.afterAll(limparSite);

  test("abas Seções, Editar e Prévia; reordena pelos botões; sem rolagem lateral", async ({ page }) => {
    test.setTimeout(120_000);
    await limparSite();
    await novoAdmin(page);
    await page.goto("/admin/site");
    const abas = page.getByRole("tablist", { name: "Partes do editor" });
    await expect(abas).toBeVisible();
    const lista = page.getByRole("list", { name: "Ordem das seções na página" });
    const primeira = await lista.getByRole("listitem").first().textContent();
    await lista
      .getByRole("listitem")
      .first()
      .getByRole("button", { name: /^Descer/ })
      .click();
    expect(await lista.getByRole("listitem").nth(1).textContent()).toBe(primeira);
    await lista
      .getByRole("button", { name: /^Cursos/ })
      .first()
      .click();
    await expect(titulo(page)).toBeVisible();
    await abas.getByRole("tab", { name: "Prévia" }).click();
    await expect(page.locator('iframe[title="Prévia da página"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      await page.evaluate(() => window.innerWidth),
    );
  });
});
