import type { Metadata } from "next";
import { Suspense } from "react";
import { FormRedefinirSenha } from "./form-redefinir-senha";

export const metadata: Metadata = { title: "Nova senha" };

export default function PaginaRedefinirSenha() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Escolha uma nova senha</h1>
      {/* O formulário lê o token da URL, por isso fica dentro do Suspense. */}
      <Suspense fallback={<p className="mt-6 text-secundario">Carregando…</p>}>
        <FormRedefinirSenha />
      </Suspense>
    </>
  );
}
