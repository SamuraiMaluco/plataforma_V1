import Link from "next/link";
import { Bolinha } from "@/components/bolinha";
import { type AulaDoCurso, aulasPorModulo } from "@/lib/cursos";

/**
 * Índice do curso dentro da aula: módulos, aulas, quais já foram assistidas e em qual o
 * aluno está. Só lê o que já existe (aulas do curso e aulas assistidas do aluno).
 * <details> aberto: no celular o aluno recolhe e fica só com a aula.
 */
export function ConteudoCurso({
  cursoId,
  aulas,
  atualId,
  assistidas,
}: {
  cursoId: string;
  aulas: AulaDoCurso[];
  atualId: string;
  assistidas: Set<string>;
}) {
  const feitas = aulas.filter((a) => assistidas.has(a.id)).length;
  const grupos = aulasPorModulo(aulas);
  const fracao = aulas.length ? feitas / aulas.length : 0;
  return (
    <details open className="group rounded-cartao border border-borda bg-cartao shadow-cartao">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-cartao px-5 py-3 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="block font-semibold">Conteúdo do curso</span>
          <span className="block text-[13px] text-secundario">
            {feitas} de {aulas.length} {aulas.length === 1 ? "aula assistida" : "aulas assistidas"}
          </span>
        </span>
        <span aria-hidden="true" className="text-secundario transition-transform group-open:rotate-180">
          ▾
        </span>
      </summary>
      <div className="px-5 pb-4">
        <div
          role="progressbar"
          aria-label="Aulas assistidas"
          aria-valuemin={0}
          aria-valuemax={aulas.length}
          aria-valuenow={feitas}
          className="h-1.5 overflow-hidden rounded-full bg-trilho"
        >
          <div className="h-full rounded-full bg-esmeralda" style={{ width: `${Math.round(fracao * 100)}%` }} />
        </div>
        <nav aria-label="Aulas do curso" className="mt-3 flex flex-col gap-3">
          {grupos.map((g) => (
            <div key={g.id}>
              {grupos.length > 1 || g.id !== "outras" ? (
                <h3 className="mb-1 text-[13px] font-semibold text-apoio">{g.titulo}</h3>
              ) : null}
              <ol className="flex flex-col">
                {g.aulas.map((a) => {
                  const atual = a.id === atualId;
                  const vista = assistidas.has(a.id);
                  return (
                    <li key={a.id}>
                      <Link
                        href={`/cursos/${cursoId}/aulas/${a.id}`}
                        aria-current={atual ? "page" : undefined}
                        className={`flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-[14px] ${
                          atual ? "bg-foco-claro font-semibold text-foco-escuro" : "hover:bg-hover"
                        }`}
                      >
                        <Bolinha estado={vista ? "cheia" : "vazia"} tamanho={16} />
                        <span className="min-w-0 flex-1">{a.titulo}</span>
                        <span className="sr-only">{vista ? "(assistida)" : "(não assistida)"}</span>
                        {a.duracaoMinutos ? (
                          <span className="shrink-0 text-[12px] text-secundario">{a.duracaoMinutos} min</span>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </nav>
      </div>
    </details>
  );
}
