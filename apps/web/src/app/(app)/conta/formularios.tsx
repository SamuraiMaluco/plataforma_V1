"use client";

import { errosPorCampo, nomeSchema, SENHA_MIN, trocarSenhaSchema } from "@app/validators";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";

type Mensagem = { tipo: "erro" | "sucesso"; texto: string } | null;

export function FormNome({ nomeAtual }: { nomeAtual: string }) {
  const router = useRouter();
  const pronto = usePronto();
  const [erro, setErro] = useState<string | undefined>();
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    const v = nomeSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
    if (!v.success) {
      setErro(errosPorCampo(v.error).nome);
      return;
    }
    setErro(undefined);
    setEnviando(true);
    try {
      const { error } = await authClient.updateUser({ name: v.data.nome });
      if (error) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(error) });
        return;
      }
      setMensagem({ tipo: "sucesso", texto: "Nome atualizado." });
      router.refresh();
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex flex-col gap-4">
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <Campo id="nome" name="nome" rotulo="Nome" defaultValue={nomeAtual} autoComplete="name" erro={erro} />
      <div>
        <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
          {enviando ? "Salvando…" : "Salvar nome"}
        </Botao>
      </div>
    </form>
  );
}

export function FormSenha() {
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    const formulario = e.currentTarget;
    const v = trocarSenhaSchema.safeParse(Object.fromEntries(new FormData(formulario)));
    if (!v.success) {
      setErros(errosPorCampo(v.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const { error } = await authClient.changePassword({
        currentPassword: v.data.senhaAtual,
        newPassword: v.data.senha,
        // Senha nova derruba as sessões de outros aparelhos (este continua).
        revokeOtherSessions: true,
      });
      if (error) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(error) });
        return;
      }
      formulario.reset();
      setMensagem({ tipo: "sucesso", texto: "Senha alterada. As sessões em outros aparelhos foram encerradas." });
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex flex-col gap-4">
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <Campo
        id="senha-atual"
        name="senhaAtual"
        type="password"
        rotulo="Senha atual"
        autoComplete="current-password"
        erro={erros.senhaAtual}
      />
      <Campo
        id="senha-nova"
        name="senha"
        type="password"
        rotulo="Nova senha"
        autoComplete="new-password"
        erro={erros.senha}
        dica={`Pelo menos ${SENHA_MIN} caracteres, com letras e números.`}
      />
      <Campo
        id="senha-confirmacao"
        name="confirmacao"
        type="password"
        rotulo="Repita a nova senha"
        autoComplete="new-password"
        erro={erros.confirmacao}
      />
      <div>
        <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
          {enviando ? "Alterando…" : "Alterar senha"}
        </Botao>
      </div>
    </form>
  );
}

export function SairDeTodos() {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState<Mensagem>(null);

  async function sair() {
    if (!window.confirm("Encerrar a sessão em todos os aparelhos, inclusive neste?")) return;
    setEnviando(true);
    setMensagem(null);
    try {
      await authClient.revokeSessions();
      router.replace("/entrar");
      router.refresh();
    } catch {
      setMensagem({ tipo: "erro", texto: "Sem conexão com o servidor. Tente de novo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <div>
        <Botao type="button" variante="secundario" onClick={sair} disabled={enviando}>
          {enviando ? "Encerrando…" : "Sair de todos os aparelhos"}
        </Botao>
      </div>
    </div>
  );
}
