"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { aceitarComCadastro, aceitarLogado, type RespostaConvite } from "./acoes";

function protegido(acao: (a: RespostaConvite | null, fd: FormData) => Promise<RespostaConvite>) {
  return async (anterior: RespostaConvite | null, fd: FormData): Promise<RespostaConvite> => {
    try {
      return await acao(anterior, fd);
    } catch (erro) {
      // redirect() funciona lançando: deixa passar.
      if (erro && typeof erro === "object" && "digest" in erro) throw erro;
      return { ok: false, mensagem: mensagemDeErro(erro) };
    }
  };
}

export function FormCadastroProfessor({ token, nome, email }: { token: string; nome: string; email: string }) {
  const pronto = usePronto();
  const [estado, acao, pendente] = useActionState(protegido(aceitarComCadastro), null);
  return (
    <form action={acao} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {estado?.mensagem ? <Aviso tipo="erro">{estado.mensagem}</Aviso> : null}
      <Campo id="convite-email" rotulo="E-mail" value={email} readOnly disabled dica="É o e-mail do convite." />
      <Campo
        id="convite-nome"
        name="nome"
        rotulo="Seu nome"
        defaultValue={nome}
        autoComplete="name"
        erro={estado?.erros?.nome}
      />
      <Campo
        id="convite-senha"
        name="senha"
        type="password"
        rotulo="Crie uma senha"
        autoComplete="new-password"
        erro={estado?.erros?.senha}
        dica="Pelo menos 8 caracteres, com letra e número."
      />
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="aceiteTermos" className="mt-0.5 size-4 accent-foco" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" target="_blank" className="font-medium text-foco">
            Termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" target="_blank" className="font-medium text-foco">
            Política de privacidade
          </Link>
          .
        </span>
      </label>
      {estado?.erros?.aceiteTermos ? <p className="text-sm text-erro">{estado.erros.aceiteTermos}</p> : null}
      <Botao type="submit" disabled={!pronto || pendente}>
        {pendente ? "Criando…" : "Criar meu acesso de professor"}
      </Botao>
    </form>
  );
}

export function FormAceitarLogado({ token }: { token: string }) {
  const pronto = usePronto();
  const [estado, acao, pendente] = useActionState(protegido(aceitarLogado), null);
  return (
    <form action={acao} className="mt-6 flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      {estado?.mensagem ? <Aviso tipo="erro">{estado.mensagem}</Aviso> : null}
      <Botao type="submit" disabled={!pronto || pendente}>
        {pendente ? "Aceitando…" : "Aceitar e virar professor"}
      </Botao>
    </form>
  );
}
