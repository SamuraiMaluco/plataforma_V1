import { z } from "zod";
import { cadastroSchema } from "./conta";

// Professores: convite pelo admin e cadastro pelo link do convite.

export const VALIDADE_CONVITE_DIAS = 7;
export const MAX_BYTES_FOTO = 2 * 1024 * 1024; // 2 MB

export const conviteSchema = z.object({
  nome: cadastroSchema.shape.nome,
  email: cadastroSchema.shape.email,
});

/** Cadastro pela página do convite: o e-mail vem do convite, nunca do formulário. */
export const aceiteConviteSchema = z.object({
  nome: cadastroSchema.shape.nome,
  senha: cadastroSchema.shape.senha,
  aceiteTermos: cadastroSchema.shape.aceiteTermos,
});

export type TipoImagem = "jpg" | "png" | "webp";

/** Confere o começo do arquivo (a extensão e o tipo do navegador não provam nada). */
export function tipoDeImagem(inicio: Uint8Array): TipoImagem | null {
  const b = (i: number) => inicio[i] ?? -1;
  if (b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return "jpg";
  if (b(0) === 0x89 && b(1) === 0x50 && b(2) === 0x4e && b(3) === 0x47) return "png";
  // RIFF....WEBP
  if (
    b(0) === 0x52 &&
    b(1) === 0x49 &&
    b(2) === 0x46 &&
    b(3) === 0x46 &&
    b(8) === 0x57 &&
    b(9) === 0x45 &&
    b(10) === 0x42 &&
    b(11) === 0x50
  )
    return "webp";
  return null;
}
