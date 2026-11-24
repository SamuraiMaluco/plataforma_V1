"use client";

import { useState, useTransition } from "react";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { definirAutor } from "./acoes";

/**
 * Autor de um curso, aula ou simulado. O admin troca aqui (salva ao escolher);
 * o professor só vê quem é.
 */
export function SeletorAutor({
  tipo,
  id,
  autorId,
  autores,
  podeTrocar,
}: {
  tipo: "CURSO" | "AULA" | "SIMULADO";
  id: string;
  autorId: string | null;
  autores: { id: string; nome: string }[];
  podeTrocar: boolean;
}) {
  const [pendente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const nome = autores.find((a) => a.id === autorId)?.nome;
  if (!podeTrocar) {
    return <span className="text-sm text-secundario">Autor: {nome ?? "sem autor"}</span>;
  }
  const campo = `autor-${tipo.toLowerCase()}-${id.slice(-6)}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={campo} className="text-secundario">
        Autor
      </label>
      <select
        id={campo}
        value={autorId ?? ""}
        disabled={pendente}
        onChange={(e) => {
          const novo = e.target.value || null;
          setAviso(null);
          iniciar(async () => {
            try {
              const r = await definirAutor(tipo, id, novo);
              setAviso({ ok: r.ok, texto: r.mensagem ?? (r.ok ? "Salvo." : "Não foi possível.") });
            } catch (falha) {
              setAviso({ ok: false, texto: mensagemDeErro(falha) });
            }
          });
        }}
        className="min-h-9 max-w-56 rounded-lg border border-borda-forte bg-cartao px-2"
      >
        <option value="">Sem autor</option>
        {autores.map((a) => (
          <option key={a.id} value={a.id}>
            {a.nome}
          </option>
        ))}
      </select>
      {aviso ? (
        <span role={aviso.ok ? "status" : "alert"} className={`text-xs ${aviso.ok ? "text-acerto" : "text-erro"}`}>
          {aviso.texto}
        </span>
      ) : null}
    </span>
  );
}
