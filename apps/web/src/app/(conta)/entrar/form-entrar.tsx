"use client";

import { entrarSchema, errosPorCampo } from "@app/validators";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";
import { mensagemDeErro as mensagemDeFalha } from "@/lib/erro-cliente";

// Mensagens de quem chega aqui depois de uma mudança na conta (?aviso=).
const AVISOS: Record<string, string> = {
  senha: "Senha alterada. Por segurança, todas as sessões foram encerradas: entre com a nova senha.",
  email: "E-mail alterado. Por segurança, todas as sessões foram encerradas: entre com o novo e-mail.",
  sessoes: "Todas as sessões foram encerradas.",
  professor: "Conta de professor criada. Entre com seu e-mail e a senha que você escolheu.",
};

// Erros que o login com Google devolve em ?error=.
const ERRO_GOOGLE_PADRAO = "Não foi possível entrar com o Google. Tente de novo.";
const ERROS_GOOGLE: Record<string, string> = {
  account_not_linked: "Já existe uma conta com esse e-mail. Entre com sua senha e conecte o Google em Minha conta.",
  unable_to_get_user_info: "Não conseguimos confirmar sua conta Google. O e-mail dela precisa estar verificado.",
  access_denied: "Login com Google cancelado.",
};

export function FormEntrar({ emailLigado }: { emailLigado: boolean }) {
  const router = useRouter();
  const parametros = useSearchParams();
  const aviso = parametros.get("aviso");
  const erroGoogle = parametros.get("error");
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
        // Desmarcado: o cookie some ao fechar o navegador (no servidor, até 7 dias).
        // Marcado: 30 dias sem uso, no máximo 90 desde o login.
        rememberMe: new FormData(evento.currentTarget).get("manter") === "on",
      });
      if (error) {
        // Conta sem confirmação e envio desligado: não dizemos "reenviamos o link".
        setErroGeral(
          error.code === "EMAIL_NOT_VERIFIED" && !emailLigado
            ? "Sua conta ainda não foi confirmada e o envio de e-mails está temporariamente indisponível, então não há link para reenviar. Fale com a equipe da plataforma para confirmar seu acesso."
            : mensagemDeErro(error),
        );
        return;
      }
      router.replace("/painel");
      router.refresh();
    } catch (falha) {
      setErroGeral(mensagemDeFalha(falha));
    } finally {
      // Sem isto o botão fica girando para sempre quando a API recusa.
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex flex-col gap-5">
      {erroGeral ? <Aviso tipo="erro">{erroGeral}</Aviso> : null}
      {!erroGeral && aviso && AVISOS[aviso] ? <Aviso tipo="sucesso">{AVISOS[aviso]}</Aviso> : null}
      {!erroGeral && erroGoogle ? <Aviso tipo="erro">{ERROS_GOOGLE[erroGoogle] ?? ERRO_GOOGLE_PADRAO}</Aviso> : null}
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
      <label className="flex items-start gap-2.5 text-sm">
        <input type="checkbox" name="manter" className="mt-0.5 size-4 accent-foco" />
        <span>
          Manter conectado neste aparelho
          <span className="block text-secundario">Não marque em computador compartilhado.</span>
        </span>
      </label>
      <Botao type="submit" disabled={!pronto || enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </Botao>
    </form>
  );
}
