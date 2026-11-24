import { formatarPreco, rotuloAcesso } from "@app/validators";
import type { ReactNode } from "react";
import type { CursoNaVitrine } from "@/lib/vitrine";
import { Autoria } from "./autoria";
import { Cartao } from "./ui";

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

/** Um curso no catálogo: o que vem nele, o preço e a ação (botão) de quem chama. */
export function CartaoCurso({
  curso,
  acao,
  destaque = false,
}: {
  curso: CursoNaVitrine;
  acao: ReactNode;
  destaque?: boolean;
}) {
  // Só conta o que existe: nada de "0 aulas" no catálogo.
  const itens = [
    curso.aulas ? plural(curso.aulas, "aula", "aulas") : null,
    curso.questoes ? plural(curso.questoes, "questão comentada", "questões comentadas") : null,
    curso.simulados ? plural(curso.simulados, "simulado", "simulados") : null,
    curso.materiais ? plural(curso.materiais, "material em PDF", "materiais em PDF") : null,
  ].filter(Boolean);
  return (
    <Cartao
      className={`flex h-full flex-col gap-4 px-6 py-6 ${destaque ? "border-foco ring-2 ring-foco/25" : ""}`}
      // Cada curso é um bloco com nome (leitores de tela e testes acham pelo nome).
      role="article"
      aria-label={curso.nome}
    >
      <div>
        <h2 className="text-[19px] font-semibold leading-snug tracking-[-0.01em]">{curso.nome}</h2>
        <Autoria autor={curso.autor} className="mt-1.5" />
        {curso.descricao ? (
          <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-[15px] text-secundario">{curso.descricao}</p>
        ) : null}
      </div>
      {itens.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm">
          {itens.map((i) => (
            <li key={i} className="before:mr-2 before:text-foco before:content-['✓']">
              {i}
            </li>
          ))}
        </ul>
      ) : null}
      {curso.materias.length > 0 ? (
        <p className="text-[13px] text-secundario">
          <span className="font-medium text-tinta">Matérias:</span> {curso.materias.join(", ")}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap items-end justify-between gap-3 border-t border-borda pt-4">
        <div>
          <p className="text-[24px] font-semibold tracking-[-0.02em]">{formatarPreco(curso.precoCentavos)}</p>
          <p className="text-[13px] text-secundario">{rotuloAcesso(curso.acessoMeses)}</p>
        </div>
        {acao}
      </div>
    </Cartao>
  );
}
