"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { Aviso, Botao } from "./ui";

/** "Entrar com Google". Conta nova vai ao catálogo; erro volta para /entrar com ?error=. */
export function BotaoGoogle({ texto = "Entrar com Google" }: { texto?: string }) {
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function ir() {
    setIndo(true);
    setErro(null);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/painel",
        newUserCallbackURL: "/cursos/catalogo",
        errorCallbackURL: "/entrar",
      });
      if (error)
        setErro(
          error.status === 429
            ? "Muitas tentativas seguidas. Aguarde alguns minutos."
            : "Não foi possível abrir o Google. Tente de novo.",
        );
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      setIndo(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <Botao type="button" variante="secundario" onClick={ir} disabled={indo}>
        {indo ? "Abrindo o Google…" : texto}
      </Botao>
    </div>
  );
}

/** Linha "ou" entre o Google e o formulário. */
export function SeparadorOu() {
  return (
    <div className="my-6 flex items-center gap-3 text-[13px] text-secundario" aria-hidden="true">
      <span className="h-px flex-1 bg-borda" />
      ou
      <span className="h-px flex-1 bg-borda" />
    </div>
  );
}
