"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Botao } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { criarNotaDaAula } from "../../../../anotacoes/acoes";
import { marcarAulaAssistida } from "../../../aula-acoes";

/** Marcar/desmarcar como assistida. O servidor confirma; a tela só reflete. */
export function BotaoAssistida({ aulaId, assistida }: { aulaId: string; assistida: boolean }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function alternar() {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await marcarAulaAssistida(aulaId, !assistida);
        if (!r.ok) setErro(r.mensagem);
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <Botao
        type="button"
        variante={assistida ? "secundario" : "primario"}
        aria-pressed={assistida}
        disabled={pendente}
        onClick={alternar}
      >
        {pendente ? "Salvando…" : assistida ? "✓ Assistida" : "Marcar como assistida"}
      </Botao>
      {erro ? (
        <span role="alert" className="text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}

/** Cria uma anotação ligada à aula e abre no editor ao lado do vídeo. */
export function NovaAnotacaoDaAula({
  aulaId,
  base,
  discreto = false,
}: {
  aulaId: string;
  base: string;
  discreto?: boolean;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  function criar() {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await criarNotaDaAula(aulaId);
        if (!r.ok) {
          setErro(r.mensagem);
          return;
        }
        // scroll: false para o vídeo não sair do lugar.
        router.push(`${base}?nota=${r.id}` as Route, { scroll: false });
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <Botao type="button" variante={discreto ? "texto" : "primario"} disabled={pendente} onClick={criar}>
        {pendente ? "Criando…" : "Nova anotação"}
      </Botao>
      {erro ? (
        <span role="alert" className="text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}
