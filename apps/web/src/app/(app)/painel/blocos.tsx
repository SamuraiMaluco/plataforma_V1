import Link from "next/link";
import { Bolinha, estadoPorFracao } from "@/components/bolinha";
import { aulasPorModulo, type Curso, type progresso } from "@/lib/cursos";

export type LinhaCurso = { curso: Curso } & ReturnType<typeof progresso>;

const MAXIMO_NO_CARTAO = 20;

/**
 * As respostas de hoje como um cartão-resposta: bolinha cheia = certa, anel
 * vermelho = errada, tracejada = em branco (só completa a linha; não é meta).
 */
export function CartaoRespostaDeHoje({
  respostas,
  temQuestoes,
}: {
  respostas: { id: string; correta: boolean }[];
  temQuestoes: boolean;
}) {
  const certas = respostas.filter((r) => r.correta).length;
  const erradas = respostas.length - certas;
  const mostradas = respostas.slice(-MAXIMO_NO_CARTAO);
  const casas = Math.max(10, Math.ceil(mostradas.length / 5) * 5);
  const brancas = casas - mostradas.length;
  const resumo =
    respostas.length === 0
      ? "Nenhuma questão respondida hoje."
      : `${respostas.length} ${respostas.length === 1 ? "respondida" : "respondidas"} hoje, ${certas} ${certas === 1 ? "certa" : "certas"}.`;

  return (
    <section
      aria-labelledby="cartao-hoje"
      className="flex flex-col rounded-[6px_28px_28px_28px] bg-oceano px-8 pt-8 pb-7 text-white"
    >
      <h2 id="cartao-hoje" className="text-[22px] font-semibold">
        Cartão-resposta de hoje
      </h2>
      <p className="mt-1.5 mb-6 text-[15px] text-tinta-apoio">{resumo}</p>
      <div
        role="img"
        aria-label={
          respostas.length === 0
            ? "Nenhuma questão respondida hoje"
            : `Hoje: ${certas} ${certas === 1 ? "certa" : "certas"} e ${erradas} ${erradas === 1 ? "errada" : "erradas"}`
        }
        className="grid grid-cols-5 justify-items-center gap-x-2.5 gap-y-3.5"
      >
        {mostradas.map((r) => (
          <Bolinha key={r.id} estado={r.correta ? "cheia" : "errada"} tamanho={34} escura />
        ))}
        {Array.from({ length: brancas }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: casas vazias, sem identidade própria.
          <Bolinha key={`branca-${i}`} estado="vazia" tamanho={34} escura />
        ))}
      </div>
      {respostas.length > MAXIMO_NO_CARTAO ? (
        <p className="mt-3 text-[13px] text-tinta-apoio">Mostrando as últimas {MAXIMO_NO_CARTAO}.</p>
      ) : null}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-6 text-[13px] text-tinta-texto">
        <span className="flex items-center gap-1.5">
          <Bolinha estado="cheia" tamanho={12} escura />
          certa
        </span>
        <span className="flex items-center gap-1.5">
          <Bolinha estado="errada" tamanho={12} escura />
          errada
        </span>
        <span className="flex items-center gap-1.5">
          <Bolinha estado="vazia" tamanho={12} escura />
          em branco
        </span>
        {temQuestoes ? (
          <Link
            href="/questoes"
            className="ml-auto rounded-full font-semibold text-white underline decoration-white/35 underline-offset-4 hover:decoration-white"
          >
            {respostas.length === 0 ? "Resolver questões" : "Resolver mais"}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

/** Seus cursos: cada módulo é uma bolinha, preenchida conforme as aulas assistidas. */
export function CursosComModulos({ linhas, assistidas }: { linhas: LinhaCurso[]; assistidas: Set<string> }) {
  if (linhas.length === 0) return null;
  return (
    <section aria-labelledby="seus-cursos">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h2 id="seus-cursos" className="text-[30px] font-bold">
          Seus cursos
        </h2>
        <Link href="/cursos/catalogo" className="link-caneta">
          Ver o catálogo
        </Link>
      </div>
      <ul className="mt-4 overflow-hidden rounded-[22px] bg-cartao">
        {linhas.map(({ curso, feitas, total, proxima }, i) => {
          const modulos = aulasPorModulo(curso.aulas);
          return (
            <li key={curso.id} className={i > 0 ? "border-t border-borda" : ""}>
              <Link
                href={`/cursos/${curso.id}`}
                className="group grid grid-cols-[minmax(0,1fr)] items-center gap-x-7 gap-y-3 px-[clamp(20px,3vw,32px)] py-6 transition-colors hover:bg-hover/60 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_minmax(0,0.9fr)]"
              >
                <span>
                  <span className="block text-[22px] font-semibold tracking-[-0.015em]">{curso.nome}</span>
                  <span className="mt-1 block text-sm text-secundario">
                    {total === 0
                      ? "Sem aulas ainda"
                      : `${feitas} de ${total} ${total === 1 ? "aula assistida" : "aulas assistidas"}`}
                  </span>
                </span>
                {modulos.length > 0 ? (
                  <span
                    role="img"
                    aria-label={`${modulos.filter((m) => m.aulas.every((a) => assistidas.has(a.id))).length} de ${modulos.length} módulos concluídos`}
                    className="flex flex-wrap gap-2"
                  >
                    {modulos.map((m) => {
                      const vistas = m.aulas.filter((a) => assistidas.has(a.id)).length;
                      const fracao = vistas / m.aulas.length;
                      return (
                        <Bolinha
                          key={m.id}
                          estado={estadoPorFracao(fracao)}
                          fracao={fracao}
                          titulo={`${m.titulo}: ${vistas} de ${m.aulas.length}`}
                          className="transition-transform duration-200 group-hover:scale-105"
                        />
                      );
                    })}
                  </span>
                ) : (
                  <span />
                )}
                <span className="text-sm text-apoio md:text-right">
                  {proxima ? `Próxima: ${proxima.titulo}` : total > 0 ? "Curso concluído" : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
