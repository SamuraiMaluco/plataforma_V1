"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { criarNota } from "../acoes";

/** Cria uma anotação (no assunto dado, ou solta) e abre no editor. */
export function NovaPagina({
  disciplinaId,
  assuntoId = null,
  rotulo = "Nova anotação",
  discreto = false,
}: {
  disciplinaId: string;
  assuntoId?: string | null;
  rotulo?: string;
  discreto?: boolean;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  function criar() {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await criarNota(disciplinaId, assuntoId);
        if (!r.ok) {
          setErro(r.mensagem);
          return;
        }
        router.push(`/anotacoes/${disciplinaId}?nota=${r.id}`);
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={criar}
        disabled={pendente}
        className={
          discreto
            ? "min-h-8 rounded-md px-2 text-left text-[13px] font-medium text-foco hover:bg-foco-claro disabled:opacity-55"
            : "inline-flex min-h-11 items-center justify-center rounded-lg bg-foco px-5 font-semibold text-white hover:bg-foco-escuro disabled:opacity-55"
        }
      >
        {pendente ? "Criando…" : rotulo}
      </button>
      {erro ? (
        <span role="alert" className="text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}
