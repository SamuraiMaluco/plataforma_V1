// Importa questões de um arquivo .json para o banco, pelo terminal.
// Mesmo formato e mesmas regras da tela Administração › Banco de questões › Importar.
//
//   pnpm db:importar caminho\para\questoes.json             (só mostra o que faria)
//   pnpm db:importar caminho\para\questoes.json --gravar    (grava de verdade)
//
// Opções: --publicar (publica as completas; o resto entra como rascunho)
//         --atualizar (questão que já existe é sobrescrita; o padrão é pular)
//         --nao-criar (não cria disciplina/assunto/banca/órgão que faltar)

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { analisarArquivo, MAX_BYTES_IMPORTACAO } from "@app/validators";

const env = path.resolve(import.meta.dirname, "../../../.env");
if (existsSync(env)) process.loadEnvFile(env);
const { prisma, importarQuestoes } = await import("../src/index");

const argumentos = process.argv.slice(2);
const arquivo = argumentos.find((a) => !a.startsWith("--"));
const tem = (opcao: string) => argumentos.includes(opcao);

async function principal() {
  if (!arquivo) throw new Error("Informe o arquivo: pnpm db:importar caminho\\para\\questoes.json");
  // pnpm roda o comando dentro de packages/db: caminho relativo vale a partir de onde você digitou.
  const caminho = path.resolve(process.env.INIT_CWD ?? process.cwd(), arquivo);
  if (!existsSync(caminho)) throw new Error(`Arquivo não encontrado: ${caminho}`);
  if (statSync(caminho).size > MAX_BYTES_IMPORTACAO) throw new Error("Arquivo maior que 5 MB. Divida em partes.");

  let json: unknown;
  try {
    json = JSON.parse(readFileSync(caminho, "utf8").replace(/^﻿/, ""));
  } catch (erro) {
    throw new Error(`O arquivo não é um JSON válido: ${erro instanceof Error ? erro.message : erro}`);
  }
  const analise = analisarArquivo(json);
  for (const e of analise.erros) {
    console.warn(`  ${e.indice < 0 ? "Arquivo" : `Questão ${e.indice + 1}`}: ${e.mensagens.join(" ")}`);
  }
  if (analise.itens.length === 0) throw new Error("Nenhuma questão válida para importar.");

  const admin = await prisma.user.findFirst({ where: { papel: "ADMIN" }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("Nenhum admin encontrado (as questões precisam de um autor).");

  const gravar = tem("--gravar");
  const r = await importarQuestoes(prisma, analise.itens, {
    status: tem("--publicar") ? "PUBLICADA" : "RASCUNHO",
    criarFaltantes: !tem("--nao-criar"),
    duplicadas: tem("--atualizar") ? "atualizar" : "pular",
    autorId: admin.id,
    simular: !gravar,
  });
  for (const i of r.itens.filter((x) => x.resultado === "erro" || x.mensagem)) {
    console.warn(`  Questão ${i.indice + 1}: ${i.mensagem}`);
  }
  console.info(`
${gravar ? "Importado" : "Simulação (nada foi gravado)"}: ${analise.total} no arquivo
  novas: ${r.novas}${r.comoRascunho ? ` (${r.comoRascunho} como rascunho)` : ""}
  atualizadas: ${r.atualizadas}
  já existiam (puladas): ${r.puladas}
  com erro: ${r.comErro + analise.erros.filter((e) => e.indice >= 0).length}
  criados: ${r.criados.disciplinas.length} disciplinas, ${r.criados.assuntos.length} assuntos, ${r.criados.bancas.length} bancas, ${r.criados.orgaos.length} órgãos
${gravar ? "" : "\nPara gravar de verdade, rode de novo com --gravar.\n"}`);
}

try {
  await principal();
} catch (erro) {
  console.error(`\nNão foi possível importar: ${erro instanceof Error ? erro.message : erro}\n`);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
