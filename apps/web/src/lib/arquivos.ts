import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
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

// A chave é sempre gerada aqui (uuid + extensão; versões menores das imagens do
// site com "-w<largura>"): nada que venha do navegador vira caminho.
const CHAVE = /^[0-9a-f-]{36}(-w\d{3,4})?\.(pdf|jpg|png|webp|mp4|webm)$/;
export type ExtensaoArquivo = "pdf" | "jpg" | "png" | "webp" | "mp4" | "webm";

function caminho(chave: string): string {
  if (!CHAVE.test(chave)) throw new Error("Chave de arquivo inválida.");
  return path.join(/*turbopackIgnore: true*/ pasta(), chave);
}

/** Grava o PDF e devolve a chave. Escreve num temporário e renomeia: nunca fica arquivo pela metade. */
export async function guardarPdf(conteudo: Uint8Array): Promise<string> {
  return guardar(conteudo, "pdf");
}

/** Foto (já conferida pelo começo do arquivo: jpg, png ou webp). */
export async function guardarImagem(conteudo: Uint8Array, tipo: "jpg" | "png" | "webp"): Promise<string> {
  return guardar(conteudo, tipo);
}

async function guardar(conteudo: Uint8Array, extensao: ExtensaoArquivo): Promise<string> {
  const chave = `${randomUUID()}.${extensao}`;
  await guardarComChave(chave, conteudo);
  return chave;
}

/** Grava com uma chave já gerada no servidor (versões menores de uma imagem do site). */
export async function guardarComChave(chave: string, conteudo: Uint8Array): Promise<void> {
  await mkdir(/*turbopackIgnore: true*/ pasta(), { recursive: true });
  const destino = caminho(chave);
  const temporario = `${destino}.parte`;
  await writeFile(/*turbopackIgnore: true*/ temporario, conteudo, { flag: "wx" });
  await rename(/*turbopackIgnore: true*/ temporario, destino);
}

export class ArquivoGrandeDemais extends Error {}

/**
 * Grava um envio grande (vídeo) direto do corpo da requisição para o disco, sem
 * carregar tudo na memória: conta os bytes (corta acima do limite), calcula o
 * hash e guarda o começo do arquivo para conferir o formato. Quem chama confere o
 * começo e chama `confirmarFluxo` (ou `descartarFluxo`).
 */
export async function receberFluxo(
  corpo: ReadableStream<Uint8Array>,
  limite: number,
): Promise<{ temporario: string; bytes: number; hash: string; inicio: Uint8Array }> {
  await mkdir(/*turbopackIgnore: true*/ pasta(), { recursive: true });
  const temporario = path.join(/*turbopackIgnore: true*/ pasta(), `${randomUUID()}.envio`);
  const saida = createWriteStream(/*turbopackIgnore: true*/ temporario, { flags: "wx" });
  const hash = createHash("sha256");
  const inicio = new Uint8Array(32);
  let bytes = 0;
  const escrever = (pedaco: Uint8Array) =>
    new Promise<void>((ok, falha) => {
      saida.write(pedaco, (e) => (e ? falha(e) : ok()));
    });
  try {
    const leitor = corpo.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      if (bytes < inicio.length) inicio.set(value.subarray(0, inicio.length - bytes), bytes);
      bytes += value.byteLength;
      if (bytes > limite) {
        await leitor.cancel();
        throw new ArquivoGrandeDemais();
      }
      hash.update(value);
      await escrever(value);
    }
    await new Promise<void>((ok, falha) => saida.end((e?: Error | null) => (e ? falha(e) : ok())));
    return { temporario, bytes, hash: hash.digest("hex"), inicio };
  } catch (e) {
    saida.destroy();
    await rm(/*turbopackIgnore: true*/ temporario, { force: true });
    throw e;
  }
}

/** Dá ao envio recebido a chave definitiva. */
export async function confirmarFluxo(temporario: string, extensao: ExtensaoArquivo): Promise<string> {
  if (path.dirname(temporario) !== pasta() || !/^[0-9a-f-]{36}\.envio$/.test(path.basename(temporario)))
    throw new Error("Envio inválido.");
  const chave = `${randomUUID()}.${extensao}`;
  await rename(/*turbopackIgnore: true*/ temporario, caminho(chave));
  return chave;
}

export async function descartarFluxo(temporario: string): Promise<void> {
  if (path.dirname(temporario) !== pasta() || !/^[0-9a-f-]{36}\.envio$/.test(path.basename(temporario))) return;
  await rm(/*turbopackIgnore: true*/ temporario, { force: true });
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

/** A pasta de arquivos existe e aceita escrita (verificação de saúde). Nunca lança. */
export async function pastaDeArquivosOk(): Promise<boolean> {
  try {
    const dir = pasta();
    await mkdir(dir, { recursive: true });
    const teste = path.join(/*turbopackIgnore: true*/ dir, `.saude-${randomUUID()}`);
    await writeFile(teste, "ok");
    await rm(teste, { force: true });
    return true;
  } catch {
    return false;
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

const TIPOS_IMAGEM = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

/** Foto pública (do professor). A chave muda a cada troca, então pode ficar em cache. */
export async function respostaImagem(chave: string): Promise<Response> {
  const extensao = chave.split(".").pop() as keyof typeof TIPOS_IMAGEM;
  const tipo = TIPOS_IMAGEM[extensao];
  const arquivo = tipo ? await lerArquivo(chave) : null;
  if (!arquivo || !tipo) return new Response("Não encontrado", { status: 404 });
  return new Response(arquivo.corpo, {
    headers: {
      "Content-Type": tipo,
      "Content-Length": String(arquivo.bytes),
      "Cache-Control": "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

const TIPOS_MIDIA = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
} as const;

/**
 * Mídia pública do site (imagem ou vídeo). A chave muda a cada envio, então o
 * cache pode ser longo e imutável. Vídeo atende pedidos de faixa (Range): é o que
 * permite avançar o vídeo e é exigido pelo Safari.
 */
export async function respostaMidia(chave: string, request: Request): Promise<Response> {
  const extensao = chave.split(".").pop() as keyof typeof TIPOS_MIDIA;
  const tipo = TIPOS_MIDIA[extensao];
  if (!tipo || !CHAVE.test(chave)) return new Response("Não encontrado", { status: 404 });
  let tamanho: number;
  try {
    tamanho = (await stat(/*turbopackIgnore: true*/ caminho(chave))).size;
  } catch {
    return new Response("Não encontrado", { status: 404 });
  }
  const comuns = {
    "Content-Type": tipo,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  const faixa = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (faixa && (faixa[1] || faixa[2])) {
    let inicio = faixa[1] ? Number(faixa[1]) : Math.max(0, tamanho - Number(faixa[2]));
    let fim = faixa[1] && faixa[2] ? Number(faixa[2]) : tamanho - 1;
    fim = Math.min(fim, tamanho - 1);
    inicio = Math.max(0, inicio);
    if (inicio > fim || inicio >= tamanho) {
      return new Response(null, { status: 416, headers: { ...comuns, "Content-Range": `bytes */${tamanho}` } });
    }
    const corpo = Readable.toWeb(
      createReadStream(/*turbopackIgnore: true*/ caminho(chave), { start: inicio, end: fim }),
    ) as ReadableStream;
    return new Response(corpo, {
      status: 206,
      headers: {
        ...comuns,
        "Content-Length": String(fim - inicio + 1),
        "Content-Range": `bytes ${inicio}-${fim}/${tamanho}`,
      },
    });
  }
  const corpo = Readable.toWeb(createReadStream(/*turbopackIgnore: true*/ caminho(chave))) as ReadableStream;
  return new Response(corpo, { headers: { ...comuns, "Content-Length": String(tamanho) } });
}
