import type { Metadata } from "next";
import Link from "next/link";
import { TelaAvulsa } from "@/components/tela-avulsa";

// Endereço que não existe (ou conteúdo que esta pessoa não pode ver: a regra é
// responder "não encontrado", nunca "proibido").
export const metadata: Metadata = { title: "Página não encontrada", robots: { index: false } };

export default function NaoEncontrada() {
  return (
    <TelaAvulsa>
      <p className="font-mono text-[13px] font-semibold tracking-[0.08em] text-secundario">ERRO 404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-[-0.02em]">Página não encontrada</h1>
      <p className="mt-2 text-secundario">
        O endereço pode estar errado, ou o conteúdo saiu do ar. Se você chegou aqui por um link nosso, avise a equipe.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/painel"
          className="inline-flex min-h-11 items-center rounded-lg bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
        >
          Ir para o início
        </Link>
        <Link href="/catalogo" className="inline-flex min-h-11 items-center px-3 font-medium text-foco">
          Ver os cursos
        </Link>
      </div>
    </TelaAvulsa>
  );
}
