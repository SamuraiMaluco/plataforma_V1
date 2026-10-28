import type { Route } from "next";
import Link from "next/link";
import type { NotaComLocal } from "@/lib/anotacoes";

const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

/** Onde a anotação mora: "Língua Portuguesa › Crase · aula Crase sem mistério". */
export function localDaNota(n: NotaComLocal, comMateria = true): string {
  const caminho = [comMateria ? n.disciplina.nome : null, n.assunto?.nome].filter(Boolean).join(" › ");
  return [caminho || null, n.aula ? `aula ${n.aula.titulo}` : null].filter(Boolean).join(" · ") || "Sem assunto";
}

/**
 * Lista de anotações com o lugar de cada uma. Dentro de um curso, a anotação
 * feita numa aula dele abre na própria aula (com o vídeo ao lado).
 */
export function ListaAnotacoes({
  notas,
  comMateria = true,
  curso,
}: {
  notas: NotaComLocal[];
  comMateria?: boolean;
  curso?: { id: string; aulas: Set<string> };
}) {
  return (
    <ul className="divide-y divide-borda">
      {notas.map((n) => {
        const naAula = curso && n.aulaId && curso.aulas.has(n.aulaId);
        const href = (
          naAula ? `/cursos/${curso.id}/aulas/${n.aulaId}?nota=${n.id}` : `/anotacoes/${n.disciplina.id}?nota=${n.id}`
        ) as Route;
        return (
          <li key={n.id}>
            <Link href={href} className="block px-5 py-3.5 hover:bg-superficie sm:px-6">
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-medium">{n.titulo}</span>
                <span className="text-[12px] text-secundario">{quando.format(n.atualizadaEm)}</span>
              </span>
              <span className="block text-[13px] text-secundario">{localDaNota(n, comMateria)}</span>
              {n.resumo ? (
                <span className="mt-0.5 line-clamp-2 block font-serif text-sm text-secundario">{n.resumo}</span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
