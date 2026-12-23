import type { ReactNode } from "react";

/** Dado que o dono do site ainda precisa preencher (nada de inventar dado jurídico). */
export function Lacuna({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-rascunho-claro px-1 font-medium text-rascunho" title="Falta preencher">
      [{children}]
    </mark>
  );
}
