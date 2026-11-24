"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Aviso, Botao, BotaoLink } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { apagarQuestao } from "../questoes/acoes";
import { publicarPendentes } from "./acoes";

/** Botões da questão em revisão: publicar (e ir para a próxima), editar, apagar. */
export function AcoesRevisao({
  id,
  proximaId,
  bloqueada,
  filtro,
}: {
  id: string;
  proximaId: string | null;
  bloqueada: boolean;
  filtro: string;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);

  const irPara = (proxima: string | null) => {
    const p = new URLSearchParams(filtro);
    if (proxima) p.set("q", proxima);
    else p.delete("q");
    const busca = p.toString();
    router.replace(`/admin/pendentes${busca ? `?${busca}` : ""}` as Route);
  };

  function publicar() {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await publicarPendentes([id]);
        if (!r.ok) setErro(r.mensagem);
        else irPara(proximaId);
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }

  function apagar() {
    if (!window.confirm("Apagar esta questão? Isso não pode ser desfeito.")) return;
    setErro(null);
    iniciar(async () => {
      try {
        const r = await apagarQuestao(id);
        if (!r.ok) setErro(r.mensagem ?? "Não foi possível apagar.");
        else irPara(proximaId);
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {erro ? <Aviso tipo="erro">{erro}</Aviso> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Botao type="button" onClick={publicar} disabled={pendente || bloqueada}>
          {pendente ? "Aguarde…" : proximaId ? "Publicar e ir para a próxima" : "Publicar"}
        </Botao>
        <BotaoLink href={`/admin/questoes/${id}` as Route} variante="secundario">
          Editar
        </BotaoLink>
        {proximaId ? (
          <Botao type="button" variante="texto" onClick={() => irPara(proximaId)} disabled={pendente}>
            Pular
          </Botao>
        ) : null}
        <Botao
          type="button"
          variante="texto"
          className="ml-auto text-erro! hover:bg-erro-claro!"
          onClick={apagar}
          disabled={pendente}
        >
          Apagar
        </Botao>
      </div>
    </div>
  );
}

/** "Publicar todas as limpas": só as sem pendência e sem aviso de formatação. */
export function PublicarLimpas({ ids }: { ids: string[] }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  if (ids.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <Botao
        type="button"
        variante="secundario"
        disabled={pendente}
        onClick={() => {
          if (!window.confirm(`Publicar ${ids.length} questões sem pendência nem aviso, sem abrir uma a uma?`)) return;
          setMensagem(null);
          iniciar(async () => {
            try {
              const r = await publicarPendentes(ids);
              if (!r.ok) setMensagem({ tipo: "erro", texto: r.mensagem });
              else {
                setMensagem({ tipo: "sucesso", texto: `${r.publicadas} publicadas.` });
                router.replace("/admin/pendentes");
              }
            } catch (falha) {
              setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
            }
          });
        }}
      >
        {pendente ? "Publicando…" : `Publicar as ${ids.length} sem aviso`}
      </Botao>
      {mensagem ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
    </div>
  );
}
