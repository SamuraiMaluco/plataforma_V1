import { z } from "zod";

// Schemas compartilhados: o formulário valida no navegador para dar resposta
// rápida, e o servidor (Better Auth) valida de novo. O navegador nunca é a
// única barreira.

export const SENHA_MIN = 8;
export const SENHA_MAX = 128;

const email = z
  .string()
  .trim()
  .min(1, "Informe seu e-mail.")
  .max(254, "E-mail longo demais.")
  .pipe(z.email("E-mail inválido."))
  .transform((valor) => valor.toLowerCase());

const senhaNova = z
  .string()
  .min(SENHA_MIN, `A senha precisa de pelo menos ${SENHA_MIN} caracteres.`)
  .max(SENHA_MAX, `A senha pode ter no máximo ${SENHA_MAX} caracteres.`)
  .regex(/[A-Za-zÀ-ÿ]/, "A senha precisa ter pelo menos uma letra.")
  .regex(/[0-9]/, "A senha precisa ter pelo menos um número.");

export const cadastroSchema = z.object({
  nome: z.string().trim().min(2, "Informe seu nome.").max(80, "O nome pode ter no máximo 80 caracteres."),
  email,
  senha: senhaNova,
  // Checkbox: "on" quando marcado. O servidor confere de novo (lib/auth.ts).
  aceiteTermos: z.literal("on", { error: "Para criar a conta, aceite os Termos de uso." }),
});

export const entrarSchema = z.object({
  email,
  // No login não repetimos as regras de senha forte: só exigimos que exista.
  senha: z.string().min(1, "Informe sua senha.").max(SENHA_MAX, "Senha longa demais."),
});

export const esqueciSenhaSchema = z.object({ email });

export const redefinirSenhaSchema = z
  .object({
    senha: senhaNova,
    confirmacao: z.string(),
  })
  .refine((dados) => dados.senha === dados.confirmacao, {
    message: "As senhas não são iguais.",
    path: ["confirmacao"],
  });

export const nomeSchema = z.object({ nome: cadastroSchema.shape.nome });

export const trocarSenhaSchema = z
  .object({
    senhaAtual: z.string().min(1, "Informe a senha atual."),
    senha: senhaNova,
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As senhas não são iguais.", path: ["confirmacao"] })
  .refine((d) => d.senha !== d.senhaAtual, {
    message: "A nova senha precisa ser diferente da atual.",
    path: ["senha"],
  });

export const trocarEmailSchema = z.object({
  novoEmail: email,
  senhaAtual: z.string().min(1, "Informe a senha atual.").max(SENHA_MAX),
});

export type Cadastro = z.infer<typeof cadastroSchema>;
export type Entrar = z.infer<typeof entrarSchema>;
export type EsqueciSenha = z.infer<typeof esqueciSenhaSchema>;
export type RedefinirSenha = z.infer<typeof redefinirSenhaSchema>;
