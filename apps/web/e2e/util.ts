import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { PASTA_EMAILS } from "../playwright.config";

export function emailUnico(prefixo: string) {
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@teste.local`;
}

export async function linkDoEmail(para: string): Promise<string> {
  // O servidor grava o e-mail de forma assíncrona: espera ele aparecer.
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    try {
      const { texto } = JSON.parse(await readFile(path.join(PASTA_EMAILS, `${para}.json`), "utf8"));
      const link = texto.match(/https?:\/\/\S+/)?.[0];
      if (link) return link;
    } catch {
      // ainda não chegou
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Nenhum e-mail chegou para ${para}`);
}

// O Next tem um "alert" invisível próprio (anúncio de rota): filtramos pelo texto.
export function aviso(page: Page, texto: string) {
  return page.getByRole("alert").filter({ hasText: texto });
}

export async function cadastrarEConfirmar(page: Page, nome: string, email: string, senha: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill(nome);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(senha);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.goto(await linkDoEmail(email));
  await expect(page).toHaveURL(/\/painel$/);
}

/** Torna a conta admin direto no banco (não existe tela para isso, de propósito). */
export async function tornarAdmin(email: string) {
  const cliente = new Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    const r = await cliente.query("UPDATE usuarios SET papel = 'ADMIN' WHERE email = $1", [email]);
    expect(r.rowCount).toBe(1);
  } finally {
    await cliente.end();
  }
}

/** Aceita o próximo "Tem certeza?" do navegador. */
export function aceitarConfirmacao(page: Page) {
  page.once("dialog", (d) => d.accept());
}

/**
 * Cria direto no banco uma disciplina com uma questão publicada (autor: o dono
 * do e-mail). Mais rápido que passar pelo painel admin, que tem teste próprio.
 */
export async function criarQuestaoPublicada(
  email: string,
  dados: { enunciado: string; comentario: string; correta: "A" | "B" | "C" | "D" },
): Promise<{ disciplinaId: string; questaoId: string }> {
  const cliente = new Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    const sufixo = Math.random().toString(36).slice(2, 8);
    const { rows: usuario } = await cliente.query("SELECT id FROM usuarios WHERE email = $1", [email]);
    const { rows: disciplina } = await cliente.query(
      `INSERT INTO disciplinas (id, nome, slug, "atualizadaEm") VALUES (gen_random_uuid(), $1, $2, now()) RETURNING id`,
      [`Disciplina E2E ${sufixo}`, `disciplina-e2e-${sufixo}`],
    );
    const { rows: questao } = await cliente.query(
      `INSERT INTO questoes (id, tipo, status, enunciado, comentario, "disciplinaId", "criadoPorId", "atualizadaEm")
       VALUES (gen_random_uuid(), 'MULTIPLA_ESCOLHA', 'PUBLICADA', $1, $2, $3, $4, now()) RETURNING id`,
      [dados.enunciado, dados.comentario, disciplina[0].id, usuario[0].id],
    );
    for (const letra of ["A", "B", "C", "D"]) {
      await cliente.query(
        `INSERT INTO alternativas (id, "questaoId", letra, texto, correta) VALUES (gen_random_uuid(), $1, $2, $3, $4)`,
        [questao[0].id, letra, `Alternativa ${letra} ${sufixo}`, letra === dados.correta],
      );
    }
    return { disciplinaId: disciplina[0].id, questaoId: questao[0].id };
  } finally {
    await cliente.end();
  }
}

/** Concurso e simulado publicados com as questões dadas, na ordem. */
export async function criarSimuladoPublicado(
  questaoIds: string[],
  dados: { titulo: string; tempoMinutos?: number },
): Promise<{ simuladoId: string }> {
  const cliente = new Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    const sufixo = Math.random().toString(36).slice(2, 8);
    const { rows: concurso } = await cliente.query(
      `INSERT INTO concursos (id, nome, slug, status, "atualizadoEm") VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', now()) RETURNING id`,
      [`Concurso E2E ${sufixo}`, `concurso-e2e-${sufixo}`],
    );
    const { rows: simulado } = await cliente.query(
      `INSERT INTO simulados (id, "concursoId", titulo, "tempoMinutos", status, "atualizadoEm")
       VALUES (gen_random_uuid(), $1, $2, $3, 'PUBLICADO', now()) RETURNING id`,
      [concurso[0].id, dados.titulo, dados.tempoMinutos ?? null],
    );
    for (const [ordem, questaoId] of questaoIds.entries()) {
      await cliente.query(`INSERT INTO simulados_questoes ("simuladoId", "questaoId", ordem) VALUES ($1, $2, $3)`, [
        simulado[0].id,
        questaoId,
        ordem,
      ]);
    }
    return { simuladoId: simulado[0].id };
  } finally {
    await cliente.end();
  }
}

/** Roda um SQL de apoio no banco de teste (ex.: vencer o prazo de uma tentativa). */
export async function sql(texto: string, valores: unknown[] = []) {
  const cliente = new Client({ connectionString: process.env.DATABASE_URL });
  await cliente.connect();
  try {
    return (await cliente.query(texto, valores)).rows;
  } finally {
    await cliente.end();
  }
}
