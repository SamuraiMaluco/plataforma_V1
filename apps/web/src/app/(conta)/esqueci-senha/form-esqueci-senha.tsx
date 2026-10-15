"use client";

import { errosPorCampo, esqueciSenhaSchema } from "@app/validators";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";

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
      const { error } = await authClient.requestPasswordReset({
        email: validacao.data.email,
        redirectTo: "/redefinir-senha",
      });
      if (error) {
        setErroGeral(mensagemDeErro(error));
        return;
      }
      setEnviado(true);
    } catch {
      setErroGeral("Sem conexão com o servidor. Confira sua internet e tente de novo.");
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
          Se houver uma conta com esse e-mail, enviamos um link para escolher uma nova senha. Ele vale por 1 hora.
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
