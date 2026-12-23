import Link from "next/link";
import { Cartao } from "@/components/ui";
import { type Acesso, podeVerCurso } from "@/lib/acesso";
import { assistidasDoAluno, cursosPublicados, progresso } from "@/lib/cursos";

/** Progresso nas aulas, curso a curso (Desempenho). Só dos cursos que o aluno tem; sem nenhum, não mostra nada. */
export async function ProgressoAulas({ usuarioId, acesso }: { usuarioId: string; acesso: Acesso }) {
  const cursos = (await cursosPublicados()).filter((c) => podeVerCurso(acesso, c.id));
  if (cursos.length === 0) return null;
  const assistidas = await assistidasDoAluno(
    usuarioId,
    cursos.flatMap((c) => c.aulas.map((a) => a.id)),
  );
  const linhas = cursos.map((c) => ({ curso: c, ...progresso(c, assistidas) }));

  return (
    <Cartao>
      <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Aulas assistidas</h2>
      <ul className="divide-y divide-borda">
        {linhas.map(({ curso, feitas, total }) => {
          const pct = Math.round((feitas / total) * 100);
          return (
            <li key={curso.id}>
              <Link
                href={`/cursos/${curso.id}`}
                className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 px-5 py-4 hover:bg-superficie sm:grid-cols-[1fr_200px] sm:items-center sm:px-6"
              >
                <span className="font-medium">{curso.nome}</span>
                <span>
                  <span className="flex justify-between text-[12px] text-secundario">
                    <span>Assistidas</span>
                    <span className="tabular-nums">
                      {feitas} de {total}
                    </span>
                  </span>
                  {/* biome-ignore lint/a11y/useSemanticElements: <meter> nativo não aceita o visual da barra fina. */}
                  <span
                    role="meter"
                    aria-label={`Aulas assistidas em ${curso.nome}`}
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="mt-1 block h-1.5 overflow-hidden rounded-full bg-trilho"
                  >
                    <span className="block h-full rounded-full bg-foco" style={{ width: `${pct}%` }} />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Cartao>
  );
}
