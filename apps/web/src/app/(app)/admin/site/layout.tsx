import type { Route } from "next";
import type { ReactNode } from "react";
import { exigirAdmin } from "@/lib/sessao";
import { Subabas } from "../abas-admin";

// Personalização do Site: só admin (o proxy já responde 404 aos outros; aqui confere de novo).
export const instant = false;

export default async function LayoutSite({ children }: { children: ReactNode }) {
  await exigirAdmin();
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div>
        <h1 className="text-[28px] leading-tight">Personalização do site</h1>
        <p className="mt-1 max-w-[70ch] text-secundario">
          Monte a página inicial, a identidade visual e o que aparece nela, sem mexer em código. Nada muda para o
          visitante até você publicar.
        </p>
      </div>
      <Subabas
        rotulo="Partes do site"
        itens={[
          { href: "/admin/site" as Route, rotulo: "Página inicial" },
          { href: "/admin/site/identidade" as Route, rotulo: "Identidade visual" },
          { href: "/admin/site/midias" as Route, rotulo: "Mídias" },
          { href: "/admin/site/professores" as Route, rotulo: "Professores" },
          { href: "/admin/site/depoimentos" as Route, rotulo: "Depoimentos" },
          { href: "/admin/site/historico" as Route, rotulo: "Histórico" },
        ]}
      />
      {children}
    </div>
  );
}
