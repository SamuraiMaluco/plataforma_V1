import "server-only";
import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";

// Armazenamento dos PDFs das aulas: uma pasta no disco do servidor.
// Em produção (Railway) a pasta fica num Volume (ARQUIVOS_DIR), senão some a cada deploy.
// Trocar por um storage S3/R2 depois = reescrever só este arquivo.
//
// Os caminhos só existem em tempo de execução: o "turbopackIgnore" diz ao build
// para não seguir esses acessos (sem ele, o projeto inteiro iria junto no servidor).

function pasta(): string {
  const configurada = process.env.ARQUIVOS_DIR?.trim();
  if (configurada) return path.resolve(/*turbopackIgnore: true*/ configurada);
  if (process.env.NODE_ENV === "production") {
    throw new Error("ARQUIVOS_DIR não configurado: crie um Volume no Railway e aponte a variável para ele.");
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), ".arquivos");
}

// A chave é sempre gerada aqui (uuid + .pdf): nada que venha do navegador vira caminho.
const CHAVE = /^[0-9a-f-]{36}\.pdf$/;

function caminho(chave: string): string {
  if (!CHAVE.test(chave)) throw new Error("Chave de arquivo inválida.");
  return path.join(/*turbopackIgnore: true*/ pasta(), chave);
}

/** Grava o PDF e devolve a chave. Escreve num temporário e renomeia: nunca fica arquivo pela metade. */
export async function guardarPdf(conteudo: Uint8Array): Promise<string> {
  const chave = `${randomUUID()}.pdf`;
  await mkdir(/*turbopackIgnore: true*/ pasta(), { recursive: true });
  const destino = caminho(chave);
  const temporario = `${destino}.parte`;
  await writeFile(/*turbopackIgnore: true*/ temporario, conteudo, { flag: "wx" });
  await rename(/*turbopackIgnore: true*/ temporario, destino);
  return chave;
}

export async function apagarArquivo(chave: string | null | undefined): Promise<void> {
  if (!chave) return;
  try {
    await rm(/*turbopackIgnore: true*/ caminho(chave), { force: true });
  } catch (erro) {
    // Arquivo que sobrou no disco não quebra nada; registra para limpar depois.
    console.error("[arquivos] não foi possível apagar", chave, erro);
  }
}

/** Abre o arquivo para enviar ao navegador sem carregar tudo na memória. null = não existe. */
export async function lerArquivo(chave: string): Promise<{ corpo: ReadableStream; bytes: number } | null> {
  try {
    const arquivo = caminho(chave);
    const info = await stat(/*turbopackIgnore: true*/ arquivo);
    return {
      corpo: Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ arquivo)) as ReadableStream,
      bytes: info.size,
    };
  } catch {
    return null;
  }
}

/** Resposta de download de um PDF guardado, ou 404 se o arquivo sumiu do disco. */
export async function respostaPdf(chave: string, nome: string): Promise<Response> {
  const arquivo = await lerArquivo(chave);
  if (!arquivo) return new Response("Não encontrado", { status: 404 });
  return new Response(arquivo.corpo, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(arquivo.bytes),
      // Baixa em vez de abrir dentro do site; nome com acento vai codificado.
      "Content-Disposition": `attachment; filename="material.pdf"; filename*=UTF-8''${encodeURIComponent(nome)}`,
      // Conteúdo pago: nada de cache compartilhado.
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
