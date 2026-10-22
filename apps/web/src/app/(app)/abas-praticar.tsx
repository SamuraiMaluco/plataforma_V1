"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS: { href: Route; rotulo: string }[] = [
  { href: "/questoes", rotulo: "Questões" },
  { href: "/simulados", rotulo: "Simulados" },
];

/** Abas de Praticar: questões avulsas e simulados são o mesmo gesto de resolver. */
export function AbasPraticar() {
  const caminho = usePathname();
  return (
    <nav aria-label="Praticar" className="overflow-x-auto">
      <ul className="flex min-w-max gap-1 border-b border-borda">
        {ABAS.map((aba) => {
          const ativa = caminho === aba.href || caminho.startsWith(`${aba.href}/`);
          return (
            <li key={aba.href}>
              <Link
                href={aba.href}
                aria-current={ativa ? "page" : undefined}
                className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium transition ${
                  ativa ? "border-foco text-tinta" : "border-transparent text-secundario hover:text-tinta"
                }`}
              >
                {aba.rotulo}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
