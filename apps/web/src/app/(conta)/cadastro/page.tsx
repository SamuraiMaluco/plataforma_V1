import type { Metadata } from "next";
import Link from "next/link";
import { FormCadastro } from "./form-cadastro";

export const metadata: Metadata = { title: "Criar conta" };

export default function PaginaCadastro() {
  return (
    <>
      <FormCadastro />
      <p className="mt-7 text-sm text-secundario">
        Já tem conta?{" "}
        <Link href="/entrar" className="font-medium text-foco hover:text-foco-escuro">
          Entrar
        </Link>
      </p>
    </>
  );
}
