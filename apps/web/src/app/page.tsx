import Link from "next/link";
import { RodapeLegal } from "@/components/rodape-legal";
import { BotaoLink, Marca } from "@/components/ui";

export default function Inicio() {
  return (
    <div className="fundo-oceano flex min-h-screen flex-col text-white">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-6">
        <Marca claro />
        <Link
          href="/entrar"
          className="px-1 py-2 text-sm font-medium text-white/85 underline underline-offset-4 hover:text-white"
        >
          Entrar
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 pb-24">
        <h1 className="max-w-2xl text-[clamp(2.25rem,5vw,3.5rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
          O curso do seu concurso, do jeito que você estuda.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-white/85">
          Aulas com anotações ao lado, materiais em PDF, simulados e questões com o gabarito explicado.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <BotaoLink href="/catalogo" className="bg-white! text-oceano! hover:bg-white/90!">
            Ver cursos
          </BotaoLink>
          <BotaoLink href="/entrar" variante="texto" className="text-white! hover:bg-white/10!">
            Já tenho conta
          </BotaoLink>
        </div>
      </main>
      <RodapeLegal />
    </div>
  );
}
