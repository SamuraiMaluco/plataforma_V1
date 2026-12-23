"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { Aviso } from "@/components/ui";
import { mensagemDeErro } from "@/lib/erro-cliente";
import { alternarNoCompilado, apagarCompilado, criarCompilado, renomearCompilado } from "./acoes";

type Tipo = "QUESTOES" | "AULAS" | "SIMULADOS";
type Compilado = { id: string; titulo: string; autor: string | null; total: number };

const NOMES: Record<Tipo, { item: string; itens: string; exemplo: string }> = {
  QUESTOES: { item: "questão", itens: "questões", exemplo: "Português da EFOMM" },
  AULAS: { item: "aula", itens: "aulas", exemplo: "Revisão de véspera" },
  SIMULADOS: { item: "simulado", itens: "simulados", exemplo: "Simulados de reta final" },
};

/** Popover simples: fecha ao clicar fora ou com Esc. */
function Popover({
  rotulo,
  botao,
  children,
}: {
  rotulo: string;
  botao: ReactNode;
  children: (fechar: () => void) => ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const fechar = () => ref.current?.removeAttribute("open");
  useEffect(() => {
    function fora(e: MouseEvent) {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) fechar();
    }
    document.addEventListener("click", fora);
    return () => document.removeEventListener("click", fora);
  });
  return (
    <details
      ref={ref}
      className="relative shrink-0"
      onKeyDown={(e) => {
        if (e.key === "Escape") fechar();
      }}
    >
      <summary className="flex min-h-9 cursor-pointer list-none items-center rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover [&::-webkit-details-marker]:hidden">
        {botao}
        {/* O nome lido começa pelo texto visível (WCAG 2.5.3) e diz de qual item é. */}
        <span className="sr-only">: {rotulo}</span>
      </summary>
      <div className="absolute right-0 z-30 mt-1 w-72 rounded-lg border border-borda bg-cartao p-2 shadow-cartao">
        {children(fechar)}
      </div>
    </details>
  );
}

/** "+ Compilado" em cada linha do banco: marcar/desmarcar compilados, ou criar um na hora. */
export function BotaoCompilado({
  tipo,
  itemId,
  itemTitulo,
  compilados,
  marcados,
}: {
  tipo: Tipo;
  itemId: string;
  itemTitulo: string;
  compilados: { id: string; titulo: string }[];
  marcados: string[];
}) {
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [novo, setNovo] = useState("");
  const em = new Set(marcados);

  function rodar(acao: () => Promise<{ ok: boolean; mensagem?: string }>, depois?: () => void) {
    setErro(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) setErro(r.mensagem ?? "Não foi possível.");
        else depois?.();
      } catch (falha) {
        setErro(mensagemDeErro(falha));
      }
    });
  }

  return (
    <Popover
      rotulo={`Compilados de ${itemTitulo}`}
      botao={em.size ? `✓ Em ${em.size} ${em.size === 1 ? "compilado" : "compilados"}` : "+ Compilado"}
    >
      {() => (
        <div className="flex flex-col gap-1" aria-busy={pendente}>
          <p className="px-1 pb-1 text-[15px] font-semibold text-apoio">Guardar em</p>
          {compilados.length === 0 ? (
            <p className="px-1 text-sm text-secundario">Nenhum compilado ainda. Crie o primeiro abaixo.</p>
          ) : (
            <ul className="max-h-56 overflow-y-auto">
              {compilados.map((c) => (
                <li key={c.id}>
                  <label className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-1.5 text-sm hover:bg-superficie">
                    <input
                      type="checkbox"
                      checked={em.has(c.id)}
                      disabled={pendente}
                      onChange={(e) => rodar(() => alternarNoCompilado(c.id, itemId, e.target.checked))}
                      className="size-4 accent-foco"
                    />
                    <span className="truncate">{c.titulo}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-1 flex gap-1.5 border-t border-borda pt-2"
            onSubmit={(e) => {
              e.preventDefault();
              rodar(
                () => criarCompilado(tipo, novo, itemId),
                () => setNovo(""),
              );
            }}
          >
            <input
              aria-label="Nome do novo compilado"
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              placeholder="Novo compilado…"
              maxLength={100}
              className="min-h-9 min-w-0 flex-1 rounded-md border border-borda-forte px-2 text-sm"
            />
            <button
              type="submit"
              disabled={pendente || novo.trim().length < 2}
              className="min-h-9 rounded-md bg-foco px-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              Criar
            </button>
          </form>
          {erro ? (
            <p role="alert" className="px-1 text-xs text-erro">
              {erro}
            </p>
          ) : null}
        </div>
      )}
    </Popover>
  );
}

/**
 * Faixa de compilados no topo de cada banco: os compilados viram atalhos de
 * filtro. Sem nenhum, explica para que servem e convida a criar.
 */
export function BarraCompilados({
  tipo,
  base,
  compilados,
  ativo,
  manter,
}: {
  tipo: Tipo;
  /** Endereço do banco (ex.: /admin/aulas). */
  base: string;
  compilados: Compilado[];
  ativo?: string;
  /** Outros filtros da URL que continuam valendo ao trocar de compilado. */
  manter: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const [criando, setCriando] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "sucesso"; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const n = NOMES[tipo];
  const link = (compilado?: string) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(manter)) if (v) p.set(k, v);
    if (compilado) p.set("compilado", compilado);
    const q = p.toString();
    return (q ? `${base}?${q}` : base) as Route;
  };
  const atual = compilados.find((c) => c.id === ativo);

  function rodar(acao: () => Promise<{ ok: boolean; mensagem?: string; id?: string }>, depois?: (id?: string) => void) {
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        setMensagem({ tipo: r.ok ? "sucesso" : "erro", texto: r.mensagem ?? (r.ok ? "Pronto." : "Não foi possível.") });
        if (r.ok) depois?.(r.id);
      } catch (falha) {
        setMensagem({ tipo: "erro", texto: mensagemDeErro(falha) });
      }
    });
  }

  return (
    <section aria-label="Compilados" className="border-b border-borda px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-sm font-semibold">Compilados</span>
        {compilados.length ? (
          <Link
            href={link()}
            aria-current={!ativo ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${
              !ativo ? "border-foco bg-foco-claro text-foco" : "border-borda-forte text-secundario hover:text-tinta"
            }`}
          >
            Todas as {n.itens}
          </Link>
        ) : null}
        {compilados.map((c) => (
          <Link
            key={c.id}
            href={link(c.id)}
            aria-current={ativo === c.id ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm font-medium ${
              ativo === c.id
                ? "border-foco bg-foco-claro text-foco"
                : "border-borda-forte text-secundario hover:text-tinta"
            }`}
          >
            {c.titulo} <span className="tabular-nums opacity-70">{c.total}</span>
          </Link>
        ))}
        {criando ? (
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              rodar(
                () => criarCompilado(tipo, titulo),
                (id) => {
                  setTitulo("");
                  setCriando(false);
                  if (id) router.push(link(id));
                },
              );
            }}
          >
            <input
              // biome-ignore lint/a11y/noAutofocus: o campo aparece porque a pessoa clicou em criar.
              autoFocus
              aria-label="Nome do compilado"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder={`Ex.: ${n.exemplo}`}
              maxLength={100}
              className="min-h-9 w-56 rounded-full border border-borda-forte px-3 text-sm"
            />
            <button
              type="submit"
              disabled={pendente}
              className="min-h-9 rounded-full bg-foco px-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              Criar
            </button>
            <button type="button" onClick={() => setCriando(false)} className="px-2 text-sm text-secundario">
              Cancelar
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCriando(true)}
            className="rounded-full border border-dashed border-foco/60 px-3 py-1 text-sm font-medium text-foco hover:bg-foco-claro"
          >
            + Novo compilado
          </button>
        )}
      </div>
      {compilados.length === 0 && !criando ? (
        <p className="mt-2 text-[13px] text-secundario">
          Organize do seu jeito: crie compilados como “{n.exemplo}” e junte {n.itens} com o botão{" "}
          <strong className="font-semibold">+ Compilado</strong> de cada linha. Só a equipe vê.
        </p>
      ) : null}
      {atual ? (
        <CabecalhoCompilado
          compilado={atual}
          itens={n.itens}
          aoApagar={() =>
            rodar(
              () => apagarCompilado(atual.id),
              () => router.push(link()),
            )
          }
          aoRenomear={(t) => rodar(() => renomearCompilado(atual.id, t))}
          pendente={pendente}
        />
      ) : null}
      {mensagem ? (
        <div className="mt-3">
          <Aviso tipo={mensagem.tipo}>{mensagem.texto}</Aviso>
        </div>
      ) : null}
    </section>
  );
}

function CabecalhoCompilado({
  compilado,
  itens,
  aoApagar,
  aoRenomear,
  pendente,
}: {
  compilado: Compilado;
  itens: string;
  aoApagar: () => void;
  aoRenomear: (titulo: string) => void;
  pendente: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [titulo, setTitulo] = useState(compilado.titulo);
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-superficie px-3 py-2.5">
      {editando ? (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            aoRenomear(titulo);
            setEditando(false);
          }}
        >
          <input
            aria-label="Novo nome do compilado"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            maxLength={100}
            className="min-h-9 w-64 rounded-md border border-borda-forte px-2 text-sm"
          />
          <button type="submit" className="min-h-9 rounded-md bg-foco px-3 text-sm font-semibold text-white">
            Salvar
          </button>
        </form>
      ) : (
        <p className="text-sm">
          <span className="font-semibold">{compilado.titulo}</span>
          <span className="text-secundario">
            {" "}
            · {compilado.total} {itens}
            {compilado.autor ? ` · criado por ${compilado.autor}` : ""}
          </span>
        </p>
      )}
      <span className="ml-auto flex gap-1">
        {editando ? null : (
          <button
            type="button"
            onClick={() => setEditando(true)}
            className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-foco hover:bg-hover"
          >
            Renomear
          </button>
        )}
        <button
          type="button"
          disabled={pendente}
          onClick={() => {
            if (window.confirm(`Apagar o compilado "${compilado.titulo}"? Os ${itens} continuam no banco.`)) aoApagar();
          }}
          className="min-h-9 rounded-lg px-2.5 text-sm font-medium text-erro hover:bg-erro-claro disabled:opacity-55"
        >
          Apagar compilado
        </button>
      </span>
    </div>
  );
}
