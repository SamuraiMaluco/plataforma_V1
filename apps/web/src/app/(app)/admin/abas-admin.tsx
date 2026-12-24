"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Abas principais. `tambem`: outras rotas em que a aba fica marcada (o montador
// de simulado mora dentro do curso, mas é trabalho da aba Simulados).
// `soAdmin`: some para o professor (e a rota responde 404 para ele).
const ABAS: { href: Route; rotulo: string; exato?: boolean; tambem?: RegExp; soAdmin?: boolean }[] = [
  { href: "/admin", rotulo: "Visão geral", exato: true },
  { href: "/admin/concursos", rotulo: "Cursos" },
  { href: "/admin/simulados", rotulo: "Simulados", tambem: /^\/admin\/concursos\/[^/]+\/simulados\// },
  { href: "/admin/questoes", rotulo: "Banco de questões", tambem: /^\/admin\/(pendentes|importar)(\/|$)/ },
  { href: "/admin/aulas", rotulo: "Aulas" },
  { href: "/admin/disciplinas", rotulo: "Disciplinas e assuntos" },
  { href: "/admin/professores" as Route, rotulo: "Professores", soAdmin: true },
  { href: "/admin/site" as Route, rotulo: "Site", soAdmin: true },
  { href: "/admin/financeiro", rotulo: "Financeiro", soAdmin: true },
  { href: "/admin/seguranca", rotulo: "Segurança", soAdmin: true },
];

export function AbasAdmin({ admin }: { admin: boolean }) {
  const caminho = usePathname();
  const abas = ABAS.filter((a) => admin || !a.soAdmin);
  // Uma aba só marcada: a que "tambem" reconhece ganha das demais.
  const pelaRegra = abas.find((a) => a.tambem?.test(caminho));
  return (
    <nav aria-label="Seções da administração" className="mt-2 overflow-x-auto">
      <ul className="flex min-w-max gap-1 border-b border-borda">
        {abas.map((aba) => {
          const ativa = pelaRegra
            ? aba === pelaRegra
            : aba.exato
              ? caminho === aba.href
              : caminho === aba.href || caminho.startsWith(`${aba.href}/`);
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

/** Subabas dentro de uma seção (ex.: Banco de questões › Pendentes). */
export function Subabas({ rotulo, itens }: { rotulo: string; itens: { href: Route; rotulo: string }[] }) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="flex flex-wrap gap-2 text-sm">
      {itens.map((i) => {
        const ativa = caminho === i.href;
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={ativa ? "page" : undefined}
            className={`rounded-full border px-3.5 py-1.5 font-medium ${
              ativa ? "border-foco bg-foco-claro text-foco" : "border-borda-forte text-secundario hover:text-tinta"
            }`}
          >
            {i.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}

export function SubabasBanco() {
  return (
    <Subabas
      rotulo="Banco de questões"
      itens={[
        { href: "/admin/questoes", rotulo: "Questões" },
        { href: "/admin/pendentes", rotulo: "Pendentes" },
        { href: "/admin/importar", rotulo: "Importar" },
      ]}
    />
  );
}

export function SubabasFinanceiro() {
  return (
    <Subabas
      rotulo="Financeiro"
      itens={[
        { href: "/admin/financeiro", rotulo: "Resumo" },
        { href: "/admin/financeiro/pedidos", rotulo: "Pedidos" },
        { href: "/admin/financeiro/despesas", rotulo: "Despesas" },
        { href: "/admin/financeiro/mercado-pago", rotulo: "Mercado Pago" },
      ]}
    />
  );
}
