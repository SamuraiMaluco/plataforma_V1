import type { Metadata } from "next";
import Link from "next/link";
import { BotaoLink, Cartao } from "@/components/ui";
import { assistidasDoAluno, cursosPublicados, progresso } from "@/lib/cursos";
import { exigirUsuario } from "@/lib/sessao";

export const instant = false;

export const metadata: Metadata = { title: "Aulas" };

export default async function Aulas() {
  const usuario = await exigirUsuario();
  const cursos = await cursosPublicados();
  const assistidas = await assistidasDoAluno(
    usuario.id,
    cursos.flatMap((c) => c.aulas.map((a) => a.id)),
  );

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Aulas</h1>
        <p className="mt-1 text-secundario">
          Assista com suas anotações ao lado. Ao rolar a página, o vídeo vira uma janela pequena e continua tocando.
        </p>
      </header>

      {cursos.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Ainda não há aulas disponíveis</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Assim que a equipe publicar o curso de um concurso, ele aparece aqui. Enquanto isso, pratique com questões.
          </p>
          <BotaoLink href="/questoes" variante="secundario" className="mt-5">
            Resolver questões
          </BotaoLink>
        </Cartao>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {cursos.map((c) => {
            const p = progresso(c, assistidas);
            const pct = Math.round((p.feitas / p.total) * 100);
            return (
              <li key={c.id}>
                <Cartao className="flex h-full flex-col gap-3 px-5 py-5">
                  <div>
                    <Link href={`/aulas/${c.id}`} className="text-[17px] font-semibold hover:text-foco">
                      {c.nome}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-secundario">
                      {p.feitas} de {p.total} {p.total === 1 ? "aula assistida" : "aulas assistidas"}
                    </p>
                  </div>
                  <div
                    role="progressbar"
                    aria-label={`Progresso em ${c.nome}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    className="h-2 overflow-hidden rounded-full bg-superficie"
                  >
                    <div className="h-full rounded-full bg-foco" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="mt-auto pt-1">
                    {p.proxima ? (
                      <Link
                        href={`/aulas/${c.id}/${p.proxima.id}`}
                        className="text-sm font-semibold text-foco hover:text-foco-escuro"
                      >
                        {p.feitas === 0 ? "Começar" : "Continuar"}: {p.proxima.titulo} →
                      </Link>
                    ) : (
                      <Link href={`/aulas/${c.id}`} className="text-sm font-semibold text-acerto">
                        Curso concluído. Rever aulas →
                      </Link>
                    )}
                  </div>
                </Cartao>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
