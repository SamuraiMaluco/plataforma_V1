"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// Ícones só no menu. Traço fino, cor do texto. Desempenho são bolinhas subindo.
const icones = {
  inicio: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  cursos: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m10 9 5 3-5 3z" />
    </>
  ),
  anotacoes: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16zM13.5 6.5l4 4" />,
  desempenho: (
    <>
      <circle cx="7" cy="16" r="2.5" />
      <circle cx="12" cy="10" r="2.5" />
      <circle cx="17" cy="5.5" r="2.5" />
    </>
  ),
};

const estiloItem = "flex min-h-11 items-center gap-3 rounded-full px-3.5 whitespace-nowrap";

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
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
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
          ativo ? "bg-white font-semibold text-tinta" : "font-medium text-tinta-texto hover:bg-white/7 hover:text-white"
        }`}
      >
        {svg}
        {children}
      </Link>
    </li>
  );
}
