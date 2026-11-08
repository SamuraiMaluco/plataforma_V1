import type { ReactNode } from "react";

/** Dado que o dono do site ainda precisa preencher (nada de inventar dado jurídico). */
export function Lacuna({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded bg-[#fff1c2] px-1 font-medium text-[#6b4a00]" title="Falta preencher">
      [{children}]
    </mark>
  );
}
