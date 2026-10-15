"use client";

import { entrarSchema, errosPorCampo } from "@app/validators";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";

export function FormEntrar() {
  const router = useRouter();
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErroGeral(null);
    const dados = Object.fromEntries(new FormData(evento.currentTarget));
    const validacao = entrarSchema.safeParse(dados);
    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const { error } = await authClient.signIn.email({
        email: validacao.data.email,
        password: validacao.data.senha,
      });
      if (error) {
        setErroGeral(mensagemDeErro(error));
        return;
      }
      router.replace("/painel");
      router.refresh();
    } catch {
      setErroGeral("Sem conexão com o servidor. Confira sua internet e tente de novo.");
    } finally {
      // Sem isto o botão fica girando para sempre quando a API recusa.
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex flex-col gap-5">
      {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
      <Campo id="email" name="email" type="email" rotulo="E-mail" autoComplete="email" erro={erros.email} />
      <div className="flex flex-col gap-2">
        <Campo
          id="senha"
          name="senha"
          type="password"
          rotulo="Senha"
          autoComplete="current-password"
          erro={erros.senha}
        />
        <Link href="/esqueci-senha" className="self-start text-sm font-medium text-foco hover:text-foco-escuro">
          Esqueci minha senha
        </Link>
      </div>
      <Botao type="submit" disabled={!pronto || enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </Botao>
    </form>
  );
}
