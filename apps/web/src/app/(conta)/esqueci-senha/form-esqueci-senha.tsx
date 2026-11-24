"use client";

import { errosPorCampo, esqueciSenhaSchema } from "@app/validators";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { pedirRedefinicao } from "./acoes";

export function FormEsqueciSenha() {
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(null);
    const validacao = esqueciSenhaSchema.safeParse(Object.fromEntries(new FormData(evento.currentTarget)));
    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const r = await pedirRedefinicao(validacao.data.email);
      if (!r.ok) {
        setErroGeral(r.mensagem);
        return;
      }
      setEnviado(true);
    } catch (falha) {
      setErroGeral(mensagemDeErro(falha));
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    // Mesma mensagem exista ou não a conta: não revelamos quem está cadastrado.
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Confira seu e-mail</h1>
        <p className="mt-3 text-secundario">
          Se existir uma conta com esse e-mail, enviaremos instruções para redefinição de senha. O link vale por 30
          minutos e funciona uma vez só.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Recuperar senha</h1>
      <p className="mt-1 text-secundario">Enviaremos um link para você escolher uma nova senha.</p>
      <form onSubmit={enviar} method="post" noValidate className="mt-7 flex flex-col gap-5">
        {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
        <Campo id="email" name="email" type="email" rotulo="E-mail" autoComplete="email" erro={erros.email} />
        <Botao type="submit" disabled={!pronto || enviando}>
          {enviando ? "Enviando…" : "Enviar link"}
        </Botao>
      </form>
    </>
  );
}
