"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS: { href: Route; rotulo: string; exato?: boolean }[] = [
  { href: "/admin", rotulo: "Visão geral", exato: true },
  { href: "/admin/concursos", rotulo: "Concursos e simulados" },
  { href: "/admin/questoes", rotulo: "Banco de questões" },
  { href: "/admin/pendentes", rotulo: "Pendentes" },
  { href: "/admin/importar", rotulo: "Importar" },
  { href: "/admin/disciplinas", rotulo: "Disciplinas e assuntos" },
  { href: "/admin/bancas", rotulo: "Bancas" },
  { href: "/admin/orgaos", rotulo: "Órgãos" },
];

export function AbasAdmin() {
  const caminho = usePathname();
  return (
    <nav aria-label="Seções da administração" className="mt-2 overflow-x-auto">
      <ul className="flex min-w-max gap-1 border-b border-borda">
        {ABAS.map((aba) => {
          const ativa = aba.exato ? caminho === aba.href : caminho.startsWith(aba.href);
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
