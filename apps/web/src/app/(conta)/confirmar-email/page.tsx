import type { Metadata } from "next";
import { Suspense } from "react";
import { FormConfirmarEmail } from "./form-confirmar-email";

export const metadata: Metadata = { title: "Confirmar novo e-mail" };

export default function PaginaConfirmarEmail() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Confirmar novo e-mail</h1>
      {/* O formulário lê o token da URL, por isso fica dentro do Suspense. */}
      <Suspense fallback={<p className="mt-6 text-secundario">Carregando…</p>}>
        <FormConfirmarEmail />
      </Suspense>
    </>
  );
}
