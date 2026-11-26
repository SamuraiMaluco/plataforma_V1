import { MENSAGEM_EMAIL_INDISPONIVEL } from "@app/validators";
import type { ReactNode } from "react";
import { Bolinha } from "./bolinha";

/**
 * Aviso de que o envio de e-mails está desligado (EMAIL_ENABLED=false). Aparece
 * ANTES de a pessoa preencher o que depende de e-mail, para nada ficar esperando
 * um link que não vai chegar. Meia bolinha ocre: "incompleto", como no resto do site.
 */
export function AvisoEmailIndisponivel({ children }: { children?: ReactNode }) {
  return (
    <div role="status" className="flex gap-3 rounded-2xl border border-rascunho/30 bg-rascunho-claro px-4 py-3 text-sm">
      <Bolinha estado="rascunho" tamanho={16} className="mt-0.5" />
      <p className="text-[#5c4700]">
        <strong className="font-semibold">{MENSAGEM_EMAIL_INDISPONIVEL}</strong> {children}
      </p>
    </div>
  );
}
