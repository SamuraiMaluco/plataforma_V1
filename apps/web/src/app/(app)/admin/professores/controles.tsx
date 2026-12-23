"use client";

import { MAX_BYTES_FOTO } from "@app/validators";
import { useRouter } from "next/navigation";
import { createContext, type ReactNode, useContext, useRef, useState, useTransition } from "react";
import { erroDe, MensagemAcao, useAcaoFormulario, valorDe } from "@/components/admin";
import { AvisoEmailIndisponivel } from "@/components/aviso-email";
import { Botao, Campo } from "@/components/ui";
import { usePronto } from "@/components/use-pronto";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { cancelarConvite, convidarProfessor, reativarProfessor, reenviarConvite, revogarProfessor } from "./acoes";

export function FormConvite({ emailLigado }: { emailLigado: boolean }) {
  const pronto = usePronto();
  const { estado, acao, pendente, versao } = useAcaoFormulario(convidarProfessor);
  return (
    <form key={versao} action={acao} className="flex flex-col gap-4 p-5 sm:p-6">
      {emailLigado ? null : (
        <AvisoEmailIndisponivel>
          O convite vai por e-mail: dá para convidar quando o envio for ligado.
        </AvisoEmailIndisponivel>
      )}
      <MensagemAcao estado={estado} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
        <Campo
          id="convite-nome"
          name="nome"
          rotulo="Nome do professor"
          placeholder="Ex.: Ana Lima"
          defaultValue={valorDe(estado, "nome")}
          erro={erroDe(estado, "nome")}
        />
        <Campo
          id="convite-email"
          name="email"
          type="email"
          rotulo="E-mail"
          placeholder="ana@exemplo.com"
          defaultValue={valorDe(estado, "email")}
          erro={erroDe(estado, "email")}
        />
      </div>
      <p className="text-[13px] text-secundario">
        Ele recebe um link (vale 7 dias) para criar a senha e entrar como professor. Se já tiver conta de aluno com este
        e-mail, ela vira de professor ao aceitar.
      </p>
      <div>
        <Botao type="submit" disabled={!pronto || pendente || !emailLigado}>
          {pendente ? "Enviando…" : "Enviar convite"}
        </Botao>
      </div>
    </form>
  );
}

/** Botões de uma linha (reenviar, cancelar, revogar, reativar), com a resposta ao lado. */
type Aviso = { ok: boolean; texto: string };
const ContextoAvisos = createContext<((aviso: Aviso | null) => void) | null>(null);

/**
 * Lugar fixo para o resultado das ações da equipe. A mensagem não pode morar na
 * linha da pessoa: cancelar um convite ou reativar um professor tira a linha da
 * lista (ou a muda de lista) e o aviso sumia junto, antes de o admin ler.
 */
export function AvisosDaEquipe({ children }: { children: ReactNode }) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  return (
    <ContextoAvisos.Provider value={setAviso}>
      <div aria-live="polite" className="empty:hidden">
        {aviso ? (
          <p
            role={aviso.ok ? "status" : "alert"}
            className={`rounded-xl px-4 py-3 text-sm font-medium ${aviso.ok ? "bg-acerto-claro text-acerto" : "bg-erro-claro text-erro"}`}
          >
            {aviso.texto}
          </p>
        ) : null}
      </div>
      {children}
    </ContextoAvisos.Provider>
  );
}

export function BotaoAcao({
  rotulo,
  acao,
  id,
  confirmar,
  perigo = false,
}: {
  rotulo: string;
  acao: "reenviar" | "cancelar" | "revogar" | "reativar";
  id: string;
  confirmar?: string;
  perigo?: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [avisoLocal, setAvisoLocal] = useState<Aviso | null>(null);
  // Com AvisosDaEquipe em volta, o aviso vai para o lugar fixo da página.
  const avisarNaPagina = useContext(ContextoAvisos);
  const setAviso = avisarNaPagina ?? setAvisoLocal;
  const aviso = avisarNaPagina ? null : avisoLocal;
  const acoes: Record<typeof acao, (id: string) => Promise<Resultado>> = {
    reenviar: reenviarConvite,
    cancelar: cancelarConvite,
    revogar: revogarProfessor,
    reativar: reativarProfessor,
  };
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (confirmar && !window.confirm(confirmar)) return;
          setAviso(null);
          iniciar(async () => {
            try {
              const r = await acoes[acao](id);
              setAviso({ ok: r.ok, texto: r.mensagem ?? (r.ok ? "Pronto." : "Não foi possível.") });
            } catch (falha) {
              setAviso({ ok: false, texto: mensagemDeErro(falha) });
            }
          });
        }}
        className={`min-h-9 rounded-lg px-2.5 text-sm font-medium disabled:opacity-55 ${
          perigo ? "text-erro hover:bg-erro-claro" : "text-foco hover:bg-hover"
        }`}
      >
        {pendente ? "…" : rotulo}
      </button>
      {aviso ? (
        <span
          role={aviso.ok ? "status" : "alert"}
          className={`max-w-60 text-right text-xs ${aviso.ok ? "text-acerto" : "text-erro"}`}
        >
          {aviso.texto}
        </span>
      ) : null}
    </span>
  );
}

/** Foto de um membro da equipe: enviar, trocar ou tirar (rota própria, arquivo fora da Server Action). */
export function FotoEquipe({
  usuarioId,
  nome,
  foto,
  proprio = false,
}: {
  usuarioId: string;
  nome: string;
  foto: string | null;
  /** Na própria conta (sem ?usuario=). */
  proprio?: boolean;
}) {
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const url = proprio ? "/api/equipe/foto" : `/api/equipe/foto?usuario=${encodeURIComponent(usuarioId)}`;

  async function chamar(metodo: "POST" | "DELETE", arquivo?: File) {
    setAviso(null);
    if (arquivo && arquivo.size > MAX_BYTES_FOTO) {
      setAviso({ ok: false, texto: "A foto pode ter no máximo 2 MB." });
      return;
    }
    setOcupado(true);
    try {
      let corpo: FormData | undefined;
      if (arquivo) {
        corpo = new FormData();
        corpo.set("arquivo", arquivo);
      }
      const resposta = await fetch(url, { method: metodo, body: corpo });
      const r = (await resposta.json().catch(() => null)) as { ok: boolean; mensagem?: string } | null;
      setAviso({ ok: Boolean(resposta.ok && r?.ok), texto: r?.mensagem ?? "Não foi possível. Tente de novo." });
      if (resposta.ok && r?.ok) router.refresh();
    } catch (falha) {
      setAviso({ ok: false, texto: mensagemDeErro(falha) });
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  }

  return (
    <span className="flex items-center gap-3">
      {foto ? (
        // biome-ignore lint/performance/noImgElement: foto pequena servida pelo próprio site
        <img src={foto} alt={`Foto de ${nome}`} width={44} height={44} className="size-11 rounded-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-11 items-center justify-center rounded-full bg-foco-claro font-semibold text-foco"
        >
          {nome.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <span className="flex flex-col items-start">
        <label className="sr-only" htmlFor={`foto-${usuarioId}`}>
          Foto de {nome}
        </label>
        <input
          ref={entrada}
          id={`foto-${usuarioId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) void chamar("POST", f);
          }}
        />
        <span className="flex gap-1">
          <button
            type="button"
            disabled={ocupado}
            onClick={() => entrada.current?.click()}
            className="min-h-8 rounded-md px-2 text-[13px] font-medium text-foco hover:bg-hover disabled:opacity-55"
          >
            {ocupado ? "Enviando…" : foto ? "Trocar foto" : "Pôr foto"}
          </button>
          {foto ? (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => void chamar("DELETE")}
              className="min-h-8 rounded-md px-2 text-[13px] font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
            >
              Tirar
            </button>
          ) : null}
        </span>
        {aviso ? (
          <span role={aviso.ok ? "status" : "alert"} className={`text-xs ${aviso.ok ? "text-acerto" : "text-erro"}`}>
            {aviso.texto}
          </span>
        ) : null}
      </span>
    </span>
  );
}
