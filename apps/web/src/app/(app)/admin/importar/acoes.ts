"use server";

import { importarQuestoes, prisma, type RelatorioImportacao } from "@app/db";
import { analisarArquivo, type ErroDeItem, MAX_BYTES_IMPORTACAO, opcoesImportacaoSchema } from "@app/validators";
import { refresh, updateTag } from "next/cache";
import { ETIQUETA_CATALOGO } from "@/lib/catalogo";
import { exigirEquipeNaAcao } from "@/lib/sessao";

export type RespostaImportacao =
  | { ok: true; gravado: boolean; total: number; errosArquivo: ErroDeItem[]; relatorio: RelatorioImportacao }
  | { ok: false; mensagem: string };

/**
 * Verifica (gravar = false) ou importa o arquivo. As duas passam pelo mesmo
 * caminho no banco; a verificação desfaz tudo no fim. O servidor confere tudo
 * de novo ao gravar: a prévia que a tela mostrou não vale como garantia.
 */
export async function processarImportacao(
  texto: string,
  opcoesBrutas: unknown,
  gravar: boolean,
): Promise<RespostaImportacao> {
  const admin = await exigirEquipeNaAcao();
  if (typeof texto !== "string" || texto.length === 0) return { ok: false, mensagem: "Escolha um arquivo .json." };
  if (texto.length > MAX_BYTES_IMPORTACAO) return { ok: false, mensagem: "Arquivo maior que 5 MB. Divida em partes." };

  let json: unknown;
  try {
    json = JSON.parse(texto.replace(/^﻿/, ""));
  } catch (erro) {
    return {
      ok: false,
      mensagem: `O arquivo não é um JSON válido (${erro instanceof Error ? erro.message : "erro de leitura"}).`,
    };
  }
  const opcoes = opcoesImportacaoSchema.safeParse(opcoesBrutas);
  if (!opcoes.success) return { ok: false, mensagem: "Opções inválidas." };
  if (opcoes.data.simuladoId) {
    const existe = await prisma.simulado.findUnique({ where: { id: opcoes.data.simuladoId }, select: { id: true } });
    if (!existe) return { ok: false, mensagem: "O simulado escolhido não existe mais." };
  }

  const analise = analisarArquivo(json);
  const geral = analise.erros.find((e) => e.indice < 0);
  if (geral) return { ok: false, mensagem: geral.mensagens.join(" ") };

  try {
    const relatorio = await importarQuestoes(prisma, analise.itens, {
      ...opcoes.data,
      autorId: admin.id,
      simular: !gravar,
    });
    if (gravar) {
      updateTag(ETIQUETA_CATALOGO);
      refresh();
    }
    return { ok: true, gravado: gravar, total: analise.total, errosArquivo: analise.erros, relatorio };
  } catch (erro) {
    console.error("[importar] erro", erro);
    return { ok: false, mensagem: "Não foi possível importar. Nada foi gravado; tente de novo." };
  }
}
