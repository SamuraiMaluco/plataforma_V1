"use client";

import { errosPorCampo, nomeSchema, SENHA_MIN, trocarEmailSchema, trocarSenhaSchema } from "@app/validators";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { AvisoEmailIndisponivel } from "@/components/aviso-email";
import { Aviso, Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import { authClient, mensagemDeErro } from "@/lib/auth-client";
import { mensagemDeErro as mensagemDeFalha } from "@/lib/erro-cliente";
import {
  desconectarGoogle,
  encerrarOutrasSessoes,
  encerrarSessao,
  encerrarTodasSessoes,
  pedirTrocaEmail,
  prepararVinculoGoogle,
  type RespostaConta,
  trocarSenha,
} from "./acoes";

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
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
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
  const router = useRouter();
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
      const r = await trocarSenha(v.data);
      if (!r.ok) {
        setErros(r.erros ?? {});
        if (!r.erros) setMensagem({ tipo: "erro", texto: r.mensagem });
        return;
      }
      // Todas as sessões caíram, inclusive esta: entra de novo com a senha nova.
      router.replace("/entrar?aviso=senha");
      router.refresh();
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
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
        dica={`Pelo menos ${SENHA_MIN} caracteres, com letras e números. Diferente da atual.`}
      />
      <Campo
        id="senha-confirmacao"
        name="confirmacao"
        type="password"
        rotulo="Repita a nova senha"
        autoComplete="new-password"
        erro={erros.confirmacao}
      />
      <p className="text-sm text-secundario">Ao alterar, todas as sessões são encerradas e você entra de novo.</p>
      <div>
        <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
          {enviando ? "Alterando…" : "Alterar senha"}
        </Botao>
      </div>
    </form>
  );
}

export function FormEmail({ emailLigado }: { emailLigado: boolean }) {
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    const formulario = e.currentTarget;
    const v = trocarEmailSchema.safeParse(Object.fromEntries(new FormData(formulario)));
    if (!v.success) {
      setErros(errosPorCampo(v.error));
      return;
    }
    setErros({});
    setEnviando(true);
    try {
      const r = await pedirTrocaEmail(v.data);
      if (!r.ok) {
        setErros(r.erros ?? {});
        if (!r.erros) setMensagem({ tipo: "erro", texto: r.mensagem });
        return;
      }
      formulario.reset();
      setMensagem({ tipo: "sucesso", texto: r.mensagem ?? "Pedido enviado." });
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} method="post" noValidate className="flex flex-col gap-4">
      {emailLigado ? null : (
        <AvisoEmailIndisponivel>
          A troca de e-mail precisa de um link no endereço novo e volta quando o envio for ligado.
        </AvisoEmailIndisponivel>
      )}
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      <Campo
        id="novo-email"
        name="novoEmail"
        type="email"
        rotulo="Novo e-mail"
        autoComplete="email"
        erro={erros.novoEmail}
      />
      <Campo
        id="email-senha-atual"
        name="senhaAtual"
        type="password"
        rotulo="Senha atual"
        autoComplete="current-password"
        erro={erros.senhaAtual}
      />
      <p className="text-sm text-secundario">
        Enviamos um link ao novo endereço. Depois da confirmação, todas as sessões são encerradas.
      </p>
      <div>
        <Botao type="submit" variante="secundario" disabled={!pronto || enviando || !emailLigado}>
          {enviando ? "Enviando…" : "Trocar e-mail"}
        </Botao>
      </div>
    </form>
  );
}

export type SessaoNaTela = {
  id: string;
  aparelho: string;
  criadaEm: string;
  usoEm: string;
  atual: boolean;
  manterConectado: boolean;
};

/** Sessões abertas: encerrar uma, as outras ou todas. O servidor confere o dono. */
export function ListaSessoes({ sessoes }: { sessoes: SessaoNaTela[] }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<Mensagem>(null);
  const outras = sessoes.filter((s) => !s.atual).length;

  async function executar(chave: string, acao: () => Promise<RespostaConta>, confirmar?: string) {
    if (confirmar && !window.confirm(confirmar)) return;
    setOcupado(chave);
    setMensagem(null);
    try {
      const r = await acao();
      if (!r.ok) {
        setMensagem({ tipo: "erro", texto: r.mensagem });
        return;
      }
      if (r.sair) {
        router.replace("/entrar?aviso=sessoes");
        router.refresh();
        return;
      }
      if (r.mensagem) setMensagem({ tipo: "sucesso", texto: r.mensagem });
      router.refresh();
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div aria-live="polite">{mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}</div>
      <ul aria-label="Sessões abertas" className="divide-y divide-borda rounded-[10px] border border-borda">
        {sessoes.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">
                {s.aparelho}
                {s.atual ? (
                  <span className="ml-2 rounded-full bg-foco-claro px-2 py-0.5 text-[12px] font-medium text-foco">
                    Esta sessão
                  </span>
                ) : null}
              </p>
              <p className="text-[13px] text-secundario">
                Entrou em {s.criadaEm} · último uso {s.usoEm}
                {s.manterConectado ? " · mantida conectada" : ""}
              </p>
            </div>
            <Botao
              type="button"
              variante="secundario"
              disabled={ocupado !== null}
              onClick={() =>
                executar(
                  s.id,
                  () => encerrarSessao(s.id),
                  s.atual ? "Encerrar esta sessão? Você vai sair da conta neste aparelho." : undefined,
                )
              }
            >
              {ocupado === s.id ? "Encerrando…" : s.atual ? "Sair" : "Encerrar"}
            </Botao>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Botao
          type="button"
          variante="secundario"
          disabled={ocupado !== null || outras === 0}
          onClick={() => executar("outras", encerrarOutrasSessoes)}
        >
          {ocupado === "outras" ? "Encerrando…" : "Encerrar as outras sessões"}
        </Botao>
        <Botao
          type="button"
          variante="secundario"
          disabled={ocupado !== null}
          onClick={() =>
            executar("todas", encerrarTodasSessoes, "Encerrar a sessão em todos os aparelhos, inclusive neste?")
          }
        >
          {ocupado === "todas" ? "Encerrando…" : "Sair de todos os aparelhos"}
        </Botao>
      </div>
    </div>
  );
}

export type GoogleNaTela = { email: string | null; ultimoLogin: string | null } | null;

/**
 * Login com Google em Minha conta. Conectar pede a senha (prova de que é você)
 * e só então abre o Google; desconectar nunca tira o último jeito de entrar.
 */
export function SecaoGoogle({
  google,
  temSenha,
  disponivel,
  retorno,
}: {
  google: GoogleNaTela;
  temSenha: boolean;
  disponivel: boolean;
  retorno: Mensagem;
}) {
  const router = useRouter();
  const pronto = usePronto();
  const [erros, setErros] = useState<Record<string, string>>({});
  const [mensagem, setMensagem] = useState<Mensagem>(retorno);
  const [enviando, setEnviando] = useState(false);

  async function conectar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMensagem(null);
    setErros({});
    const senha = String(new FormData(e.currentTarget).get("senhaAtual") ?? "");
    if (!senha) {
      setErros({ senhaAtual: "Informe a senha atual." });
      return;
    }
    setEnviando(true);
    try {
      const r = await prepararVinculoGoogle(senha);
      if (!r.ok) {
        setErros(r.erros ?? {});
        if (!r.erros) setMensagem({ tipo: "erro", texto: r.mensagem });
        return;
      }
      const { error } = await authClient.linkSocial({
        provider: "google",
        callbackURL: "/conta?google=conectado",
        errorCallbackURL: "/conta?google=erro",
      });
      if (error) setMensagem({ tipo: "erro", texto: "Não foi possível abrir o Google. Tente de novo." });
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
    } finally {
      setEnviando(false);
    }
  }

  async function desconectar() {
    if (!window.confirm("Desconectar o Google? Você vai entrar só com e-mail e senha.")) return;
    setEnviando(true);
    setMensagem(null);
    try {
      const r = await desconectarGoogle();
      setMensagem({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem ?? "" });
      if (r.ok) router.refresh();
    } catch (falha) {
      setMensagem({ tipo: "erro", texto: mensagemDeFalha(falha) });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      {google ? (
        <>
          <p>
            Conectado{google.email ? ` como ${google.email}` : ""}.
            {google.ultimoLogin ? (
              <span className="block text-sm text-secundario">Último login pelo Google: {google.ultimoLogin}.</span>
            ) : null}
          </p>
          {temSenha ? (
            <div>
              <Botao type="button" variante="secundario" onClick={desconectar} disabled={enviando}>
                {enviando ? "Desconectando…" : "Desconectar Google"}
              </Botao>
            </div>
          ) : (
            <p className="text-sm text-secundario">
              O Google é o único jeito de entrar na sua conta. Para poder desconectá-lo, crie uma senha em “Esqueci
              minha senha”.
            </p>
          )}
        </>
      ) : !disponivel ? (
        <p className="text-secundario">O login com Google ainda não está disponível.</p>
      ) : !temSenha ? (
        <p className="text-secundario">Crie uma senha antes de conectar o Google.</p>
      ) : (
        <form onSubmit={conectar} method="post" noValidate className="flex flex-col gap-4">
          <p className="text-secundario">
            Entre também com sua conta Google (precisa ser do mesmo e-mail). Para confirmar que é você, digite sua
            senha.
          </p>
          <Campo
            id="google-senha-atual"
            name="senhaAtual"
            type="password"
            rotulo="Senha atual"
            autoComplete="current-password"
            erro={erros.senhaAtual}
          />
          <div>
            <Botao type="submit" variante="secundario" disabled={!pronto || enviando}>
              {enviando ? "Abrindo o Google…" : "Conectar Google"}
            </Botao>
          </div>
        </form>
      )}
    </div>
  );
}
