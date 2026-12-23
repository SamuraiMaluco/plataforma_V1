import Link from "next/link";
import type { ReactNode } from "react";
import { Marca } from "@/components/ui";

/** Moldura das telas fora da área logada (404, erro geral): fundo oceano e cartão. */
export function TelaAvulsa({ children }: { children: ReactNode }) {
  return (
    <div className="fundo-oceano flex min-h-screen flex-col px-4 py-6">
      <header className="mx-auto w-full max-w-5xl text-white">
        <Link href="/" className="inline-block rounded-lg">
          <Marca claro />
          <span className="sr-only">, página inicial</span>
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[460px] rounded-xl border border-borda bg-cartao p-7 text-center shadow-flutuante sm:p-9">
          {children}
        </div>
      </main>
    </div>
  );
}
