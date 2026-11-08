import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { usuarioOpcional } from "@/lib/sessao";
import { DATA_TERMOS } from "@/lib/termos";
import { FormAceite } from "./form-aceite";

// Lê a sessão: a página espera por ela.
export const instant = false;

export const metadata: Metadata = { title: "Termos de uso" };

export default async function AceitarTermos() {
  const usuario = await usuarioOpcional();
  if (!usuario) redirect("/entrar");
  if (usuario.termosEmDia) redirect("/painel");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Termos de uso</h1>
      <p className="mt-2 text-secundario">
        Antes de continuar, confirme que leu os Termos de uso (versão de {DATA_TERMOS}).
      </p>
      <FormAceite />
    </>
  );
}
