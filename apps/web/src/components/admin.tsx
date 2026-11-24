"use client";

import { type ReactNode, useActionState, useMemo, useState, useTransition } from "react";
import type { Resultado } from "@/lib/acao";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { Aviso } from "./ui";

/**
 * Liga um formulário a uma Server Action.
 *
 * Depois de cada envio o React reinicia o formulário, e os <select> voltariam
 * ao valor de quando a página abriu (sumiria a disciplina escolhida, por exemplo).
 * Por isso devolvemos `versao`: use como `key` do <form>, e ele é recriado já
 * com o que o admin digitou (valorDe) ou limpo, se deu certo.
 */
export function useAcaoFormulario(
  acaoDoServidor: (anterior: Resultado | null, fd: FormData) => Promise<Resultado>,
  aoDarCerto?: () => void,
) {
  const [estado, acao, pendente] = useActionState(async (anterior: Resultado | null, fd: FormData) => {
    let r: Resultado;
    try {
      r = await acaoDoServidor(anterior, fd);
    } catch (falha) {
      r = { ok: false, mensagem: mensagemDeErro(falha), valores: lerValores(fd) };
    }
    if (r.ok) aoDarCerto?.();
    return r;
  }, null);
  // A versão muda junto com a resposta (e não antes), para o formulário ser
  // recriado já com os valores dela.
  const versao = useMemo(() => proximaVersao(estado), [estado]);
  return { estado, acao, pendente, versao };
}

const versoes = new WeakMap<object, number>();
let ultimaVersao = 0;
function proximaVersao(estado: Resultado | null): number {
  if (!estado) return 0;
  let v = versoes.get(estado);
  if (v === undefined) {
    ultimaVersao += 1;
    v = ultimaVersao;
    versoes.set(estado, v);
  }
  return v;
}

function lerValores(fd: FormData): Record<string, string> {
  const valores: Record<string, string> = {};
  for (const [chave, valor] of fd.entries()) if (typeof valor === "string") valores[chave] = valor;
  return valores;
}

/** Mensagem de sucesso ou erro devolvida por uma Server Action. */
export function MensagemAcao({ estado }: { estado: Resultado | null }) {
  if (!estado?.mensagem) return null;
  return <Aviso tipo={estado.ok ? "sucesso" : "erro"}>{estado.mensagem}</Aviso>;
}

/** Erro de um campo vindo do servidor. */
export function erroDe(estado: Resultado | null, campo: string): string | undefined {
  return estado && !estado.ok ? estado.erros?.[campo] : undefined;
}

/** Valor que o admin digitou, para não perder o que escreveu quando dá erro. */
export function valorDe(estado: Resultado | null, campo: string, padrao = ""): string {
  return (estado && !estado.ok ? estado.valores?.[campo] : undefined) ?? padrao;
}

/**
 * Botão de apagar com confirmação. O erro (ex.: "está em uso") aparece ao lado,
 * sem recarregar a página.
 */
export function BotaoApagar({
  acao,
  id,
  descricao,
}: {
  acao: (id: string) => Promise<Resultado>;
  id: string;
  descricao: string;
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function apagar() {
    if (!window.confirm(`Apagar ${descricao}? Isso não pode ser desfeito.`)) return;
    setErro(null);
    iniciar(async () => {
      try {
        const r = await acao(id);
        if (!r.ok) setErro(r.mensagem ?? "Não foi possível apagar.");
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={apagar}
        disabled={pendente}
        className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
      >
        {pendente ? "Apagando…" : "Apagar"}
      </button>
      {erro ? (
        <span role="alert" className="max-w-64 text-right text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}

export function BotaoTexto({ children, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-[#eef2f7] disabled:opacity-55"
      {...props}
    >
      {children}
    </button>
  );
}

export function CabecalhoSecao({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{titulo}</h1>
        {descricao ? <p className="mt-1 text-secundario">{descricao}</p> : null}
      </div>
      {acao}
    </header>
  );
}

export function EstadoVazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="font-semibold">{titulo}</p>
      {children ? <p className="mx-auto mt-1 max-w-md text-secundario">{children}</p> : null}
    </div>
  );
}
