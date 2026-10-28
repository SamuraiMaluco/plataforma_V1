"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Os únicos ícones do produto: os do menu. Traço fino, cor do texto.
const icones = {
  inicio: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  cursos: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m10 9 5 3-5 3z" />
    </>
  ),
  praticar: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  anotacoes: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />,
  desempenho: <path d="M3 20h18M6 16v-5M11 16V6M16 16v-8" />,
};

const estiloItem = "flex min-h-11 items-center gap-3 rounded-lg px-3 whitespace-nowrap";

export function ItemMenu({
  href,
  tambem = [],
  icone,
  children,
}: {
  href?: Route;
  /** Outras rotas em que o item também fica marcado (ex.: Praticar em /simulados). */
  tambem?: string[];
  icone: keyof typeof icones;
  children: ReactNode;
}) {
  const caminho = usePathname();
  const svg = (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {icones[icone]}
    </svg>
  );

  // Item sem rota ainda: aparece, mas não é link (nada de página quebrada).
  if (!href) {
    return (
      <li>
        <span className={`${estiloItem} text-white/60`} aria-disabled="true">
          {svg}
          <span className="flex-1">{children}</span>
          <span className="whitespace-nowrap text-[11px] text-white/70">em breve</span>
        </span>
      </li>
    );
  }

  const ativo = [href, ...tambem].some((r) => caminho === r || caminho.startsWith(`${r}/`));
  return (
    <li>
      <Link
        href={href}
        aria-current={ativo ? "page" : undefined}
        className={`${estiloItem} transition ${
          ativo ? "bg-white/13 font-semibold text-white" : "text-white/80 hover:bg-white/8 hover:text-white"
        }`}
      >
        {svg}
        {children}
      </Link>
    </li>
  );
}
