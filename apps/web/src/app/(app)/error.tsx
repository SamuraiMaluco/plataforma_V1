"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Botao, Cartao } from "@/components/ui";

/**
 * Erro inesperado em qualquer tela da área logada: o menu continua, só o
 * conteúdo troca por esta mensagem. Nada de tela branca (regra 8).
 * Em desenvolvimento mostra a mensagem técnica, para achar a causa rápido.
 */
export default function ErroDaArea({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Cartao className="px-6 py-10 text-center">
      <h1 className="text-[20px] font-semibold">Algo deu errado nesta tela</h1>
      <p className="mx-auto mt-2 max-w-md text-secundario">
        Já registramos o problema. Tente de novo; se continuar, avise a equipe com o código abaixo.
      </p>
      {error.digest ? <p className="mt-3 font-mono text-[13px] text-secundario">Código: {error.digest}</p> : null}
      {/does not exist in the current database/.test(error.message) ? (
        // Erro típico de banco atrasado em relação ao código (faltou aplicar migração).
        <p className="mx-auto mt-4 max-w-md rounded-lg border border-borda bg-superficie px-4 py-3 text-sm">
          O banco de dados está desatualizado. No terminal, rode <code className="font-semibold">pnpm atualizar</code> e
          suba o site de novo.
        </p>
      ) : null}
      {process.env.NODE_ENV !== "production" ? (
        <pre className="mx-auto mt-4 max-w-2xl overflow-x-auto rounded-lg bg-superficie p-3 text-left text-[12px] text-erro">
          {error.message}
        </pre>
      ) : null}
      <div className="mt-6 flex justify-center gap-3">
        <Botao type="button" onClick={() => retry()}>
          Tentar de novo
        </Botao>
        <Link href="/painel" className="inline-flex min-h-11 items-center px-3 font-medium text-foco">
          Ir para o início
        </Link>
      </div>
    </Cartao>
  );
}
