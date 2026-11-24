import type { Autor } from "@/lib/autoria";

/** "Por Fulano", com a foto (ou a inicial). Crédito de quem criou o conteúdo. */
export function Autoria({
  autor,
  tamanho = "p",
  className = "",
}: {
  autor: Autor | null;
  tamanho?: "p" | "m";
  className?: string;
}) {
  if (!autor) return null;
  const lado = tamanho === "m" ? "size-9 text-sm" : "size-6 text-[11px]";
  return (
    <span className={`inline-flex items-center gap-2 text-sm text-secundario ${className}`}>
      {autor.foto ? (
        // biome-ignore lint/performance/noImgElement: foto pequena servida pelo próprio site
        <img src={autor.foto} alt="" width={36} height={36} className={`${lado} shrink-0 rounded-full object-cover`} />
      ) : (
        <span
          aria-hidden="true"
          className={`${lado} flex shrink-0 items-center justify-center rounded-full bg-foco-claro font-semibold text-foco`}
        >
          {autor.nome.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <span>
        Por <span className="font-medium text-tinta">{autor.nome}</span>
      </span>
    </span>
  );
}
