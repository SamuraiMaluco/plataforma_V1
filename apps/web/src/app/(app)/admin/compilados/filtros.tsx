import { ORDENS } from "@/lib/compilados";

// Campos extras dos filtros dos bancos (vão dentro do <form> GET de cada banco).

const estilo = "min-h-11 max-w-56 rounded-lg border border-borda-forte bg-cartao px-3 font-normal";

export function FiltrosAutorOrdem({
  autores,
  autor,
  ordem,
  compilado,
  rotuloAutor = "Autor",
  semTitulo = false,
}: {
  autores: { id: string; nome: string }[];
  autor?: string;
  ordem: string;
  compilado?: string;
  rotuloAutor?: string;
  /** Sem a ordem por título (questões não têm título). */
  semTitulo?: boolean;
}) {
  return (
    <>
      {compilado ? <input type="hidden" name="compilado" value={compilado} /> : null}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {rotuloAutor}
        <select name="autor" defaultValue={autor ?? ""} className={estilo}>
          <option value="">Todos</option>
          {autores.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Ordem
        <select name="ordem" defaultValue={ordem} className={estilo}>
          {Object.entries(ORDENS)
            .filter(([v]) => !semTitulo || v !== "titulo")
            .map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
        </select>
      </label>
    </>
  );
}
