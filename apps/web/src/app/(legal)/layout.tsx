import Link from "next/link";
import type { ReactNode } from "react";
import { Marca } from "@/components/ui";

// Páginas públicas de Termos, Privacidade e Cookies: leitura longa, sem menu.
export default function LayoutLegal({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-superficie">
      <div className="fundo-oceano text-white">
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-5 py-6">
          <Link href="/" className="rounded-lg">
            <Marca claro />
            <span className="sr-only">, página inicial</span>
          </Link>
          <nav aria-label="Documentos" className="flex gap-4 text-sm text-white/85">
            <Link href="/termos" className="hover:text-white">
              Termos
            </Link>
            <Link href="/privacidade" className="hover:text-white">
              Privacidade
            </Link>
            <Link href="/cookies" className="hover:text-white">
              Cookies
            </Link>
          </nav>
        </header>
      </div>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <article className="documento rounded-xl border border-borda bg-cartao p-6 sm:p-10">{children}</article>
      </main>
    </div>
  );
}
