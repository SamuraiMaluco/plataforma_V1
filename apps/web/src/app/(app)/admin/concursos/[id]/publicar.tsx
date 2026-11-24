"use client";

import { useState, useTransition } from "react";
import { Aviso, Botao } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { publicarCurso } from "../editor-acoes";

/** Publicar ou voltar o curso para rascunho, com confirmação quando há pendências. */
export function BotaoPublicar({
  concursoId,
  publicado,
  pendencias,
  compacto = false,
}: {
  concursoId: string;
  publicado: boolean;
  pendencias: number;
  compacto?: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);

  function alternar() {
    if (publicado) {
      if (!window.confirm("Voltar o curso para rascunho? Os alunos deixam de vê-lo até você publicar de novo.")) return;
    } else if (
      pendencias > 0 &&
      !window.confirm(
        `Ainda há ${pendencias} ${pendencias === 1 ? "pendência" : "pendências"}. Publicar mesmo assim? Aulas incompletas não aparecem para os alunos.`,
      )
    ) {
      return;
    }
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await publicarCurso(concursoId, !publicado);
        setMensagem({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem ?? (r.ok ? "Pronto." : "Não foi possível.") });
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <Botao
        type="button"
        variante={publicado ? "secundario" : "primario"}
        disabled={pendente}
        onClick={alternar}
        className={compacto ? "min-h-10!" : ""}
      >
        {pendente ? "Salvando…" : publicado ? "Voltar para rascunho" : "Publicar curso"}
      </Botao>
      {mensagem && !compacto ? <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso> : null}
      {mensagem && compacto && mensagem.tipo === "erro" ? (
        <span role="alert" className="text-xs text-erro">
          {mensagem.texto}
        </span>
      ) : null}
    </div>
  );
}
