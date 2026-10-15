"use client";

import { cadastroSchema, errosPorCampo, SENHA_MIN } from "@app/validators";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";

export function FormCadastro() {
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [emailEnviado, setEmailEnviado] = useState<string | null>(null);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(null);
    const dados = Object.fromEntries(new FormData(evento.currentTarget));
    const validacao = cadastroSchema.safeParse(dados);
    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const { error } = await authClient.signUp.email({
        name: validacao.data.nome,
        email: validacao.data.email,
        password: validacao.data.senha,
        // Para onde o link de confirmação leva, já com a sessão aberta.
        callbackURL: "/painel",
      });
      if (error) {
        setErroGeral(mensagemDeErro(error));
        return;
      }
      setEmailEnviado(validacao.data.email);
    } catch {
      setErroGeral("Sem conexão com o servidor. Confira sua internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  if (emailEnviado) {
    return (
      <div role="status">
        <h1 className="text-2xl font-semibold tracking-[-0.02em]">Confira seu e-mail</h1>
        <p className="mt-3 text-secundario">
          Enviamos um link de confirmação para <strong className="font-semibold text-tinta">{emailEnviado}</strong>.
          Abra o link para ativar sua conta e entrar.
        </p>
        <p className="mt-3 text-sm text-secundario">
          Não chegou? Olhe a caixa de spam ou tente entrar para receber outro link.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-[-0.02em]">Criar conta</h1>
      <p className="mt-1 text-secundario">Grátis, sem cartão de crédito.</p>
      <form onSubmit={enviar} method="post" noValidate className="mt-7 flex flex-col gap-5">
        {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
        <Campo id="nome" name="nome" rotulo="Nome" autoComplete="name" erro={erros.nome} />
        <Campo id="email" name="email" type="email" rotulo="E-mail" autoComplete="email" erro={erros.email} />
        <Campo
          id="senha"
          name="senha"
          type="password"
          rotulo="Senha"
          autoComplete="new-password"
          erro={erros.senha}
          dica={`Pelo menos ${SENHA_MIN} caracteres, com letras e números.`}
        />
        <Botao type="submit" disabled={!pronto || enviando}>
          {enviando ? "Criando conta…" : "Criar conta"}
        </Botao>
      </form>
    </>
  );
}
