"use client";

import { errosPorCampo, redefinirSenhaSchema, SENHA_MIN } from "@app/validators";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";

export function FormRedefinirSenha() {
  const parametros = useSearchParams();
  const token = parametros.get("token");
  const erroNaUrl = parametros.get("error");

  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [concluido, setConcluido] = useState(false);

  if (!token || erroNaUrl) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Aviso tipo="erro">Este link expirou ou já foi usado.</Aviso>
        <Link href="/esqueci-senha" className="font-medium text-foco hover:text-foco-escuro">
          Pedir um novo link
        </Link>
      </div>
    );
  }

  if (concluido) {
    return (
      <div className="mt-6 flex flex-col gap-4">
        <Aviso tipo="sucesso">Senha alterada. Por segurança, encerramos as sessões abertas em outros aparelhos.</Aviso>
        <Link href="/entrar" className="font-medium text-foco hover:text-foco-escuro">
          Entrar com a nova senha
        </Link>
      </div>
    );
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!token) return;
    setErroGeral(null);
    const validacao = redefinirSenhaSchema.safeParse(Object.fromEntries(new FormData(evento.currentTarget)));
    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: validacao.data.senha, token });
      if (error) {
        setErroGeral(mensagemDeErro(error));
        return;
      }
      setConcluido(true);
    } catch {
      setErroGeral("Sem conexão com o servidor. Confira sua internet e tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="mt-7 flex flex-col gap-5">
      {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
      <Campo
        id="senha"
        name="senha"
        type="password"
        rotulo="Nova senha"
        autoComplete="new-password"
        erro={erros.senha}
        dica={`Pelo menos ${SENHA_MIN} caracteres, com letras e números.`}
      />
      <Campo
        id="confirmacao"
        name="confirmacao"
        type="password"
        rotulo="Repita a nova senha"
        autoComplete="new-password"
        erro={erros.confirmacao}
      />
      <Botao type="submit" disabled={!pronto || enviando}>
        {enviando ? "Salvando…" : "Salvar nova senha"}
      </Botao>
    </form>
  );
}
