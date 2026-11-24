"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Aviso, Botao } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { confirmarEmailNovo } from "./acoes";

export function FormConfirmarEmail() {
  const token = useSearchParams().get("token");
  const pronto = usePronto();
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);

  if (!token) {
    return (
      <div className="mt-6">
        <Aviso tipo="erro">Este link está incompleto. Abra de novo o link do e-mail.</Aviso>
      </div>
    );
  }

  if (feito) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Aviso tipo="sucesso">
          E-mail alterado. Por segurança, encerramos todas as sessões: entre de novo com o novo e-mail.
        </Aviso>
        <Link href="/entrar?aviso=email" className="font-medium text-foco hover:text-foco-escuro">
          Entrar
        </Link>
      </div>
    );
  }

  async function confirmar() {
    if (!token) return;
    setEnviando(true);
    setErro(null);
    try {
      const r = await confirmarEmailNovo(token);
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      setFeito(true);
    } catch (falha) {
      setErro(mensagemDeErro(falha));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mt-6 flex flex-col gap-5">
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <p className="text-secundario">
        Ao confirmar, este endereço passa a ser o e-mail de acesso da sua conta e todas as sessões abertas são
        encerradas.
      </p>
      <Botao type="button" onClick={confirmar} disabled={!pronto || enviando}>
        {enviando ? "Confirmando…" : "Confirmar novo e-mail"}
      </Botao>
    </div>
  );
}
