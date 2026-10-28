"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Botao } from "@/components/ui";
import { cancelarMeuPedido, pedirCurso } from "./acoes";

/** "Quero este curso": grátis entra direto; pago vira pedido aguardando pagamento. */
export function BotaoPedir({ concursoId, rotulo = "Quero este curso" }: { concursoId: string; rotulo?: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "ok"; texto: string } | null>(null);
  function pedir() {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await pedirCurso(concursoId);
        if (!r.ok) {
          setMensagem({ tipo: "erro", texto: r.mensagem });
          return;
        }
        if (r.liberado) router.push(`/cursos/${concursoId}` as Route);
        else
          setMensagem({
            tipo: "ok",
            texto: `Pedido ${r.numero} registrado. Assim que o pagamento for confirmado, o curso aparece em Meus cursos.`,
          });
      } catch {
        setMensagem({ tipo: "erro", texto: "Sem conexão. Tente de novo." });
      }
    });
  }
  return (
    <span className="inline-flex max-w-full flex-col items-end gap-1.5">
      {mensagem?.tipo === "ok" ? null : (
        <Botao type="button" disabled={pendente} onClick={pedir}>
          {pendente ? "Aguarde…" : rotulo}
        </Botao>
      )}
      {mensagem ? (
        <span
          role={mensagem.tipo === "erro" ? "alert" : "status"}
          className={`max-w-72 text-right text-sm ${mensagem.tipo === "erro" ? "text-erro" : "font-medium text-acerto"}`}
        >
          {mensagem.texto}
        </span>
      ) : null}
    </span>
  );
}

export function BotaoCancelarPedido({ pedidoId, numero }: { pedidoId: string; numero: number }) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (!window.confirm(`Cancelar o pedido ${numero}?`)) return;
          setErro(null);
          iniciar(async () => {
            try {
              const r = await cancelarMeuPedido(pedidoId);
              if (!r.ok) setErro(r.mensagem ?? "Não foi possível cancelar.");
            } catch {
              setErro("Sem conexão. Tente de novo.");
            }
          });
        }}
        className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
      >
        {pendente ? "Cancelando…" : "Cancelar pedido"}
      </button>
      {erro ? (
        <span role="alert" className="text-xs text-erro">
          {erro}
        </span>
      ) : null}
    </span>
  );
}
