import type { Metadata } from "next";
import Link from "next/link";
import { FormEsqueciSenha } from "./form-esqueci-senha";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function PaginaEsqueciSenha() {
  return (
    <>
      <FormEsqueciSenha />
      <p className="mt-7 text-sm text-secundario">
        Lembrou?{" "}
        <Link href="/entrar" className="font-medium text-foco hover:text-foco-escuro">
          Voltar para entrar
        </Link>
      </p>
    </>
  );
}
