import Link from "next/link";
import { Cartao } from "@/components/ui";

// Dentro da área logada: o menu continua e só o conteúdo avisa.
export default function NaoEncontradaNaArea() {
  return (
    <Cartao className="px-6 py-10 text-center">
      <p className="font-mono text-[13px] font-semibold tracking-[0.08em] text-secundario">ERRO 404</p>
      <h1 className="mt-2 text-[20px] font-semibold">Página não encontrada</h1>
      <p className="mx-auto mt-2 max-w-md text-secundario">
        Este endereço não existe, ou este conteúdo não faz parte dos seus cursos.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/cursos"
          className="inline-flex min-h-11 items-center rounded-lg bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
        >
          Meus cursos
        </Link>
        <Link href="/painel" className="inline-flex min-h-11 items-center px-3 font-medium text-foco">
          Ir para o início
        </Link>
      </div>
    </Cartao>
  );
}
