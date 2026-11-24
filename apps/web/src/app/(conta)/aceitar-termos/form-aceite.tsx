"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { aceitarTermos } from "./acoes";

export function FormAceite() {
  const router = useRouter();
  const pronto = usePronto();
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const marcado = new FormData(e.currentTarget).get("aceite") === "on";
    if (!marcado) {
      setErro("Para continuar, aceite os Termos de uso.");
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      const r = await aceitarTermos(true);
      if (!r.ok) {
        setErro(r.mensagem ?? "Algo deu errado. Tente de novo.");
        return;
      }
      router.replace("/painel");
      router.refresh();
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="mt-6 flex flex-col gap-5">
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="aceite" className="mt-0.5 size-4 accent-foco" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" target="_blank" className="font-medium text-foco underline underline-offset-2">
            Termos de uso
          </Link>
        </span>
      </label>
      <p className="text-sm text-secundario">
        Como tratamos seus dados:{" "}
        <Link href="/privacidade" target="_blank" className="text-foco underline underline-offset-2">
          Política de Privacidade
        </Link>
        .
      </p>
      <Botao type="submit" disabled={!pronto || enviando}>
        {enviando ? "Salvando…" : "Continuar"}
      </Botao>
    </form>
  );
}
