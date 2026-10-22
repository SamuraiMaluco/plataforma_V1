import "server-only";
import { Prisma } from "@app/db";
import { errosPorCampo } from "@app/validators";
import { updateTag } from "next/cache";
import type { z } from "zod";
import { ETIQUETA_CATALOGO } from "./catalogo";

/** O que toda Server Action de cadastro devolve para a tela. */
export type Resultado =
  | { ok: true; mensagem?: string; id?: string }
  | { ok: false; mensagem?: string; erros?: Record<string, string>; valores?: Record<string, string> };

/** Lê um FormData como objeto, tratando campo vazio como ausente. */
export function lerFormulario(fd: FormData): Record<string, string> {
  const dados: Record<string, string> = {};
  for (const [chave, valor] of fd.entries()) {
    if (typeof valor === "string" && valor.trim() !== "") dados[chave] = valor;
  }
  return dados;
}

export function falhaDeValidacao(erro: z.ZodError, valores?: Record<string, string>): Resultado {
  return { ok: false, erros: errosPorCampo(erro), valores };
}

/**
 * Roda a gravação e traduz os erros do banco em mensagens para o admin.
 * Erro inesperado vai para o log do servidor e volta como mensagem genérica.
 */
export async function gravar(
  operacao: () => Promise<Resultado>,
  mensagens: { duplicado?: string; emUso?: string },
  valores?: Record<string, string>,
): Promise<Resultado> {
  try {
    const resultado = await operacao();
    // Gravação do admin: as listas em cache dos alunos (filtros) passam a valer na hora.
    if (resultado.ok) updateTag(ETIQUETA_CATALOGO);
    return resultado;
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError) {
      if (erro.code === "P2002")
        return { ok: false, mensagem: mensagens.duplicado ?? "Já existe um cadastro igual.", valores };
      if (erro.code === "P2003")
        return { ok: false, mensagem: mensagens.emUso ?? "Está em uso e não pode ser apagado.", valores };
      if (erro.code === "P2025")
        return { ok: false, mensagem: "Este cadastro não existe mais. Recarregue a página.", valores };
    }
    console.error("[admin] erro ao gravar", erro);
    return { ok: false, mensagem: "Não foi possível salvar. Tente de novo.", valores };
  }
}
