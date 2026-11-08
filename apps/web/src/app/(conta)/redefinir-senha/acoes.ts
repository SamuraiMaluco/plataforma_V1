"use server";

import { prisma, redefinirSenhaComToken } from "@app/db";
import { redefinirSenhaSchema } from "@app/validators";
import { headers } from "next/headers";
import { after } from "next/server";
import { avisarMudanca, gerarHashSenha } from "@/lib/conta";
import { MENSAGEM_LIMITE_SEGURANCA, registrarEvento, verificarLimite } from "@/lib/seguranca";

export type RespostaNovaSenha =
  | { ok: true }
  | { ok: false; mensagem: string; linkInvalido?: boolean; erros?: Record<string, string> };

/** Nova senha pelo link do e-mail. Uso único, 30 minutos; derruba todas as sessões. */
export async function definirNovaSenha(token: string, senha: string, confirmacao: string): Promise<RespostaNovaSenha> {
  const cabecalhos = await headers();
  const limite = await verificarLimite("NOVA_SENHA", { cabecalhos });
  if (!limite.ok) return { ok: false, mensagem: MENSAGEM_LIMITE_SEGURANCA };
  if (typeof token !== "string" || token.length < 20 || token.length > 100) {
    await registrarEvento("RESET_SENHA_FALHOU", { cabecalhos, detalhe: "invalido" });
    return { ok: false, linkInvalido: true, mensagem: "Este link expirou ou já foi usado. Peça um novo." };
  }
  const v = redefinirSenhaSchema.safeParse({ senha, confirmacao });
  if (!v.success) {
    const erros: Record<string, string> = {};
    for (const i of v.error.issues) erros[String(i.path[0])] ??= i.message;
    return { ok: false, mensagem: "Confira os campos.", erros };
  }

  const r = await redefinirSenhaComToken(prisma, token, await gerarHashSenha(v.data.senha));
  if (!r.ok) {
    await registrarEvento("RESET_SENHA_FALHOU", { cabecalhos, detalhe: r.falha });
    return { ok: false, linkInvalido: true, mensagem: "Este link expirou ou já foi usado. Peça um novo." };
  }
  await registrarEvento("RESET_SENHA_CONCLUIDO", { cabecalhos, usuarioId: r.usuarioId });
  after(async () => {
    try {
      const u = await prisma.user.findUnique({ where: { id: r.usuarioId }, select: { email: true } });
      if (u)
        await avisarMudanca(
          u.email,
          "Sua senha foi redefinida",
          "A senha da sua conta acabou de ser redefinida pelo link enviado por e-mail.",
        );
    } catch (erro) {
      console.error("[conta] falha ao avisar a redefinição", erro instanceof Error ? erro.message : "");
    }
  });
  return { ok: true };
}
