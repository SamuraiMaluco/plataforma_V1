"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { Dialogo } from "@/site/editor/dialogo";
import { previaDaVersao, restaurarVersaoAcao } from "../acoes";

type Versao = {
  id: string;
  numero: number;
  noAr: boolean;
  nota: string | null;
  em: string | null;
  autor: string | null;
};

const quando = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

export function ListaHistorico({
  pagina,
  titulo,
  versoes,
  temRascunho,
}: {
  pagina: "inicio" | "global";
  titulo: string;
  versoes: Versao[];
  temRascunho: boolean;
}) {
  const [confirmar, setConfirmar] = useState<Versao | null>(null);
  const [previa, setPrevia] = useState<{ v: Versao; src: string } | null>(null);
  const [msg, setMsg] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const editor = (pagina === "inicio" ? "/admin/site" : "/admin/site/identidade") as Route;

  return (
    <section aria-labelledby={`h-${pagina}`} className="flex flex-col gap-3">
      <h2 id={`h-${pagina}`} className="text-[20px] font-semibold">
        {titulo}
      </h2>
      {msg ? (
        <Aviso tipo={msg.tipo}>
          {msg.texto}{" "}
          {msg.tipo === "sucesso" ? (
            <Link href={editor} className="font-semibold underline">
              Abrir no editor
            </Link>
          ) : null}
        </Aviso>
      ) : null}
      {versoes.length === 0 ? (
        <p className="rounded-2xl bg-cartao p-5 text-secundario">
          Nada publicado ainda: o site mostra{" "}
          {pagina === "inicio" ? "a página inicial original" : "a identidade original"}.
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-borda rounded-2xl border border-borda bg-cartao">
          {versoes.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  Versão {v.numero}
                  {v.noAr ? (
                    <span className="ml-2 rounded-full bg-acerto-claro px-2 py-0.5 text-[12px] text-acerto">no ar</span>
                  ) : null}
                </p>
                <p className="text-sm text-secundario">
                  {quando(v.em)}
                  {v.autor ? `, por ${v.autor}` : ""}
                  {v.nota ? `: ${v.nota}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() =>
                    iniciar(async () => {
                      try {
                        const r = await previaDaVersao(v.id);
                        if ("erro" in r) setMsg({ tipo: "erro", texto: r.erro });
                        else setPrevia({ v, src: `/admin/site/previa?id=${r.id}` });
                      } catch (e) {
                        setMsg({ tipo: "erro", texto: mensagemDeErro(e) });
                      }
                    })
                  }
                  className="min-h-10 rounded-full px-3 text-sm font-semibold text-foco hover:bg-foco-claro"
                >
                  Ver
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmar(v)}
                  className="min-h-10 rounded-full border-[1.5px] border-borda-forte px-3 text-sm font-semibold"
                >
                  Restaurar…
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Dialogo
        aberto={confirmar !== null}
        aoFechar={() => setConfirmar(null)}
        titulo={`Restaurar a versão ${confirmar?.numero}?`}
      >
        <p>
          Ela volta para o rascunho, para você conferir na prévia. O site só muda quando você publicar.
          {temRascunho ? " O rascunho atual é substituído (as versões publicadas continuam no histórico)." : ""}
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => setConfirmar(null)} className="min-h-11 rounded-full px-5 font-semibold">
            Cancelar
          </button>
          <button
            type="button"
            disabled={pendente}
            onClick={() =>
              iniciar(async () => {
                if (!confirmar) return;
                try {
                  const r = await restaurarVersaoAcao(pagina, confirmar.id);
                  setMsg({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem });
                } catch (e) {
                  setMsg({ tipo: "erro", texto: mensagemDeErro(e) });
                }
                setConfirmar(null);
              })
            }
            className="min-h-11 rounded-full bg-foco px-5 font-semibold text-white"
          >
            {pendente ? "Restaurando…" : "Restaurar no rascunho"}
          </button>
        </div>
      </Dialogo>
      <Dialogo aberto={previa !== null} aoFechar={() => setPrevia(null)} titulo={`Versão ${previa?.v.numero}`} largo>
        {previa ? (
          <iframe
            src={previa.src}
            title={`Prévia da versão ${previa.v.numero}`}
            className="h-[70vh] w-full rounded-xl border border-borda"
          />
        ) : null}
      </Dialogo>
    </section>
  );
}
