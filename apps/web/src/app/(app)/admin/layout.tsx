import type { ReactNode } from "react";
import { exigirEquipe } from "@/lib/sessao";
import { AbasAdmin } from "./abas-admin";

// A checagem acontece ANTES de qualquer parte da área admin ser enviada:
// quem não é admin recebe um 404 de verdade, sem ver nem o esqueleto da tela.
// `instant = false` permite ao layout esperar a sessão no servidor.
export const instant = false;

export default async function LayoutAdmin({ children }: { children: ReactNode }) {
  const usuario = await exigirEquipe();
  const admin = usuario.papel === "ADMIN";
  return (
    <div className="flex flex-col gap-7">
      <div>
        <p className="text-[15px] font-semibold text-apoio">{admin ? "Administração" : "Área do professor"}</p>
        <AbasAdmin admin={admin} />
      </div>
      {children}
    </div>
  );
}
