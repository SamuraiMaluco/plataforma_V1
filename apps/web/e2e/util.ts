import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { Client } from "pg";
import { BANCO_E2E, PASTA_EMAILS } from "../playwright.config";
import { CONTA_MP, SEGREDO_MP, URL_MP } from "./mercadopago-simulado";

export function emailUnico(prefixo: string) {
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@teste.local`;
}

/** Link do último e-mail para o endereço (com `contem`, espera um link que tenha esse trecho). */
export async function linkDoEmail(para: string, contem?: string): Promise<string> {
  // O servidor grava o e-mail de forma assíncrona: espera ele aparecer.
  for (let tentativa = 0; tentativa < 50; tentativa++) {
    try {
      const { texto } = JSON.parse(await readFile(path.join(PASTA_EMAILS, `${para}.json`), "utf8"));
      const link = texto.match(/https?:\/\/\S+/)?.[0];
      if (link && (!contem || link.includes(contem))) return link;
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
  await page.getByLabel("Li e aceito os Termos de uso").check();
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
  await page.goto(await linkDoEmail(email));
  // Depois de confirmar, o aluno cai no catálogo para escolher o curso.
  await expect(page).toHaveURL(/\/cursos\/catalogo/);
}

/** Torna a conta admin direto no banco (não existe tela para isso, de propósito). */
export async function tornarAdmin(email: string) {
  const cliente = new Client({ connectionString: BANCO_E2E });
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

/** Dá ao dono do e-mail acesso vitalício ao curso (como se tivesse comprado). */
export async function matricular(email: string, cursoId: string) {
  await sql(
    `INSERT INTO matriculas ("usuarioId", "concursoId", "atualizadaEm")
     SELECT id, $2, now() FROM usuarios WHERE email = $1
     ON CONFLICT DO NOTHING`,
    [email, cursoId],
  );
}

/**
 * Cria direto no banco uma disciplina com uma questão publicada (autor: o dono
 * do e-mail) e um curso publicado com essa disciplina, já com o dono do e-mail
 * matriculado (sem curso, o aluno não vê questão nenhuma).
 * Mais rápido que passar pelo painel admin, que tem teste próprio.
 */
export async function criarQuestaoPublicada(
  email: string,
  dados: { enunciado: string; comentario: string; correta: "A" | "B" | "C" | "D" },
): Promise<{ disciplinaId: string; questaoId: string; cursoId: string }> {
  const cliente = new Client({ connectionString: BANCO_E2E });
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
    const { rows: curso } = await cliente.query(
      `INSERT INTO concursos (id, nome, slug, status, "atualizadoEm") VALUES (gen_random_uuid(), $1, $2, 'PUBLICADO', now()) RETURNING id`,
      [`Curso E2E ${sufixo}`, `curso-e2e-${sufixo}`],
    );
    await cliente.query(`INSERT INTO concursos_disciplinas ("concursoId", "disciplinaId", ordem) VALUES ($1, $2, 0)`, [
      curso[0].id,
      disciplina[0].id,
    ]);
    await cliente.query(`INSERT INTO matriculas ("usuarioId", "concursoId", "atualizadaEm") VALUES ($1, $2, now())`, [
      usuario[0].id,
      curso[0].id,
    ]);
    return { disciplinaId: disciplina[0].id, questaoId: questao[0].id, cursoId: curso[0].id };
  } finally {
    await cliente.end();
  }
}

/** Curso e simulado publicados com as questões dadas, na ordem; o e-mail dado já matriculado. */
export async function criarSimuladoPublicado(
  questaoIds: string[],
  dados: { titulo: string; tempoMinutos?: number },
  emailAluno?: string,
): Promise<{ simuladoId: string; cursoId: string }> {
  const cliente = new Client({ connectionString: BANCO_E2E });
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
    if (emailAluno) {
      await cliente.query(
        `INSERT INTO matriculas ("usuarioId", "concursoId", "atualizadaEm")
         SELECT id, $2, now() FROM usuarios WHERE email = $1`,
        [emailAluno, concurso[0].id],
      );
    }
    return { simuladoId: simulado[0].id, cursoId: concurso[0].id };
  } finally {
    await cliente.end();
  }
}

/** Roda um SQL de apoio no banco de teste (ex.: vencer o prazo de uma tentativa). */
export async function sql(texto: string, valores: unknown[] = []) {
  const cliente = new Client({ connectionString: BANCO_E2E });
  await cliente.connect();
  try {
    return (await cliente.query(texto, valores)).rows;
  } finally {
    await cliente.end();
  }
}

/** Cadastra um pagamento no Mercado Pago simulado. */
export async function pagamentoSimulado(dados: {
  id: string;
  pedidoId: string;
  valor: number;
  status?: string;
  moeda?: string;
  /** Conta que recebeu (padrão: a conta do simulado). */
  conta?: string;
}) {
  await fetch(`${URL_MP}/__simulado/pagamentos`, {
    method: "POST",
    body: JSON.stringify({
      id: dados.id,
      status: dados.status ?? "approved",
      external_reference: dados.pedidoId,
      transaction_amount: dados.valor,
      currency_id: dados.moeda ?? "BRL",
      ...(dados.conta ? { collector_id: dados.conta } : {}),
    }),
  });
}

/** Envia ao site uma notificação de pagamento como o Mercado Pago (assinada, ou não). */
export async function notificarPagamento(
  request: APIRequestContext,
  pagamentoId: string,
  opcoes: { segredo?: string; notificacaoId?: string } = {},
) {
  const ts = String(Date.now());
  const requestId = `req-${Math.random().toString(36).slice(2)}`;
  const v1 = createHmac("sha256", opcoes.segredo ?? SEGREDO_MP)
    .update(`id:${pagamentoId};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  return request.post(`/api/pagamentos/mercadopago?data.id=${pagamentoId}&type=payment`, {
    headers: { "x-signature": `ts=${ts},v1=${v1}`, "x-request-id": requestId },
    data: {
      id: opcoes.notificacaoId ?? `notif-${pagamentoId}-${ts}`,
      type: "payment",
      action: "payment.updated",
      data: { id: pagamentoId },
    },
  });
}

/** Id numérico novo para um pagamento simulado. */
export function idPagamento() {
  return String(Date.now()) + String(Math.floor(Math.random() * 1000)).padStart(3, "0");
}

/** Nenhuma conta do Mercado Pago ativa (as conectadas ficam no histórico) e o simulado volta à conta padrão. */
export async function semContaConectada() {
  await sql(`UPDATE conexoes_pagamento SET ativa = false, "desconectadoEm" = now() WHERE ativa`);
  await fetch(`${URL_MP}/__simulado/proxima-conta`, { method: "POST", body: JSON.stringify({ conta: CONTA_MP }) });
}
