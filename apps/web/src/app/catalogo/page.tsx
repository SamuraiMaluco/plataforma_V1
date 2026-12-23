import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CartaoCurso } from "@/components/cartao-curso";
import { RodapeLegal } from "@/components/rodape-legal";
import { BotaoLink, Cartao, Marca } from "@/components/ui";
import { cursosAVenda } from "@/lib/vitrine";

export const metadata: Metadata = {
  title: "Cursos",
  description: "Cursos para concursos com aulas, materiais em PDF, simulados e questões comentadas.",
};

// Vitrine pública: não lê sessão. A moldura é estática; a lista vem do banco na
// execução (nunca no build) e fica em cache por cursosAVenda() ("use cache").
export default function Catalogo() {
  return (
    <div className="min-h-screen bg-superficie">
      <div className="fundo-oceano text-white">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6">
          <Link href="/" className="rounded-lg">
            <Marca claro />
            <span className="sr-only">, página inicial</span>
          </Link>
          <Link
            href="/entrar"
            className="px-1 py-2 text-sm font-medium text-white/85 underline underline-offset-4 hover:text-white"
          >
            Entrar
          </Link>
        </header>
        <div className="mx-auto max-w-6xl px-5 pt-6 pb-14">
          <h1 className="max-w-2xl text-[clamp(2rem,4.5vw,3rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
            Escolha o seu curso
          </h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">
            Aulas, materiais, simulados e questões comentadas das matérias do seu concurso, tudo num lugar só.
          </p>
        </div>
      </div>

      <main className="relative z-10 mx-auto -mt-6 max-w-6xl px-5 pb-20">
        <Suspense fallback={<CarregandoCursos />}>
          <ListaDeCursos />
        </Suspense>
        <p className="mt-8 text-center text-sm text-secundario">
          Já tem conta?{" "}
          <Link href="/cursos/catalogo" className="font-medium text-foco">
            Entre e adicione um curso
          </Link>
        </p>
      </main>
      <RodapeLegal sobreClaro />
    </div>
  );
}

async function ListaDeCursos() {
  await connection();
  const cursos = await cursosAVenda();
  return (
    <>
      {cursos.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Os cursos abrem em breve</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Crie sua conta agora e avisamos quando as matrículas abrirem.
          </p>
          <BotaoLink href="/cadastro" className="mt-5">
            Criar conta
          </BotaoLink>
        </Cartao>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5">
          {cursos.map((c) => (
            <li key={c.id}>
              <CartaoCurso
                curso={c}
                acao={
                  <BotaoLink href={`/cadastro?curso=${c.id}`}>
                    {c.precoCentavos === 0 ? "Começar grátis" : "Quero este curso"}
                  </BotaoLink>
                }
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function CarregandoCursos() {
  return (
    <ul
      aria-busy="true"
      aria-label="Carregando cursos"
      className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-5"
    >
      {[0, 1, 2].map((i) => (
        <li key={i} className="h-72 rounded-cartao bg-cartao shadow-cartao" />
      ))}
    </ul>
  );
}
