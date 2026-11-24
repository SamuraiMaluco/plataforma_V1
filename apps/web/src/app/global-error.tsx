"use client";

import "./globals.css";
import { useEffect } from "react";

// Último recurso: falhou o próprio layout raiz. Substitui a página inteira,
// então traz o próprio <html> e não depende de nenhum componente do site.
export default function ErroGlobal({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <html lang="pt-BR">
      <body className="flex min-h-screen items-center justify-center bg-superficie px-4 font-sans text-tinta">
        <main className="w-full max-w-[460px] rounded-xl border border-borda bg-cartao p-8 text-center">
          <h1 className="text-2xl font-semibold">O site está com um problema</h1>
          <p className="mt-2 text-secundario">Tente de novo em instantes. Se continuar, avise a equipe.</p>
          {error.digest ? <p className="mt-3 font-mono text-[13px] text-secundario">Código: {error.digest}</p> : null}
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 min-h-11 rounded-lg bg-foco px-5 font-semibold text-white"
          >
            Tentar de novo
          </button>
        </main>
      </body>
    </html>
  );
}
