"use client";

import Link from "next/link";
import { useEffect } from "react";
import { TelaAvulsa } from "@/components/tela-avulsa";
import { Botao } from "@/components/ui";

/** Erro inesperado fora da área logada (entrar, cadastro, catálogo, termos). */
export default function ErroGeral({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <TelaAvulsa>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Algo deu errado</h1>
      <p className="mt-2 text-secundario">
        Já registramos o problema. Tente de novo; se continuar, avise a equipe com o código abaixo.
      </p>
      {error.digest ? <p className="mt-3 font-mono text-[13px] text-secundario">Código: {error.digest}</p> : null}
      {process.env.NODE_ENV !== "production" ? (
        <pre className="mt-4 overflow-x-auto rounded-lg bg-superficie p-3 text-left text-[12px] text-erro">
          {error.message}
        </pre>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Botao type="button" onClick={() => retry()}>
          Tentar de novo
        </Botao>
        <Link href="/" className="inline-flex min-h-11 items-center px-3 font-medium text-foco">
          Página inicial
        </Link>
      </div>
    </TelaAvulsa>
  );
}
