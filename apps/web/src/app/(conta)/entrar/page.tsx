import type { Metadata } from "next";
import Link from "next/link";
import { FormEntrar } from "./form-entrar";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Entrar</h1>
      <p className="mt-1 text-secundario">Continue de onde parou.</p>
      <div className="mt-7">
        <FormEntrar />
      </div>
      <p className="mt-7 text-sm text-secundario">
        Ainda não tem conta?{" "}
        <Link href="/cadastro" className="font-medium text-foco hover:text-foco-escuro">
          Criar conta grátis
        </Link>
      </p>
    </>
  );
}
