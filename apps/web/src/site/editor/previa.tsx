"use client";

import { useEffect, useRef, useState } from "react";
import { criarPreviaAcao } from "@/app/(app)/admin/site/acoes";
import { mensagemDeErro } from "@/lib/erro-cliente";

// Prévia ao vivo: o que está no editor (mesmo sem salvar) desenhado pelo MESMO
// renderizador da página pública, num iframe da mesma origem, na largura de
// celular, tablet ou computador (reduzida para caber, sem mudar o layout).

const APARELHOS = [
  { id: "celular", rotulo: "Celular", largura: 390 },
  { id: "tablet", rotulo: "Tablet", largura: 768 },
  { id: "computador", rotulo: "Computador", largura: 1280 },
  { id: "largo", rotulo: "Tela larga", largura: 1920 },
] as const;

export function Previa({
  documento,
  tema,
  secao,
  ampliada,
  aoAmpliar,
}: {
  documento?: unknown;
  tema?: unknown;
  /** Seção para rolar até ela. */
  secao?: string | null;
  ampliada: boolean;
  aoAmpliar: (v: boolean) => void;
}) {
  const [aparelho, setAparelho] = useState<(typeof APARELHOS)[number]["id"]>("celular");
  const [src, setSrc] = useState<string | null>(null);
  const [gerando, setGerando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [caixa, setCaixa] = useState({ w: 0, h: 0 });
  const moldura = useRef<HTMLDivElement>(null);
  const quadro = useRef<HTMLIFrameElement>(null);
  const secaoAtual = useRef(secao);
  secaoAtual.current = secao;
  const pacote = JSON.stringify({ documento, tema });

  // Gera a prévia um instante depois da última mudança (não a cada tecla).
  useEffect(() => {
    let cancelado = false;
    setGerando(true);
    const t = window.setTimeout(async () => {
      try {
        const { id } = await criarPreviaAcao(JSON.parse(pacote));
        if (!cancelado) {
          setSrc(`/admin/site/previa?id=${id}`);
          setErro(null);
        }
      } catch (e) {
        if (!cancelado) {
          setErro(mensagemDeErro(e, "Não foi possível atualizar a prévia."));
          setGerando(false);
        }
      }
    }, 700);
    return () => {
      cancelado = true;
      window.clearTimeout(t);
    };
  }, [pacote]);

  useEffect(() => {
    const el = moldura.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => e && setCaixa({ w: e.contentRect.width, h: e.contentRect.height }));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Pede à prévia para rolar até a seção escolhida.
  useEffect(() => {
    if (secao) quadro.current?.contentWindow?.postMessage({ secao, suave: true }, window.location.origin);
  }, [secao]);

  const largura = APARELHOS.find((a) => a.id === aparelho)?.largura ?? 390;
  const escala = caixa.w ? Math.min(1, caixa.w / largura) : 1;

  return (
    <div
      className={`flex min-w-0 flex-col gap-2 ${
        ampliada ? "fixed inset-0 z-50 bg-superficie p-3 sm:p-5" : "h-[min(78vh,900px)]"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <fieldset className="flex flex-wrap gap-1 rounded-xl bg-trilho p-1">
          <legend className="sr-only">Tamanho da tela</legend>
          {APARELHOS.map((a) => (
            <button
              key={a.id}
              type="button"
              aria-pressed={aparelho === a.id}
              onClick={() => setAparelho(a.id)}
              className={`min-h-9 rounded-lg px-3 text-[13px] font-semibold ${aparelho === a.id ? "bg-white shadow-sm" : "text-apoio"}`}
            >
              {a.rotulo}
            </button>
          ))}
        </fieldset>
        <div className="flex items-center gap-2 text-[13px] text-secundario">
          <span role="status" aria-live="polite">
            {erro
              ? ""
              : gerando
                ? "Atualizando…"
                : `${largura}px${escala < 1 ? ` (reduzida a ${Math.round(escala * 100)}%)` : ""}`}
          </span>
          <button
            type="button"
            onClick={() => aoAmpliar(!ampliada)}
            className="min-h-9 rounded-full border-[1.5px] border-borda-forte bg-white px-3 font-semibold text-tinta"
          >
            {ampliada ? "Fechar prévia ampliada" : "Ampliar"}
          </button>
        </div>
      </div>
      {erro ? <p className="rounded-xl bg-erro-claro px-3 py-2 text-sm text-erro">{erro}</p> : null}
      <div
        ref={moldura}
        className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-borda bg-[#e9e6dd]"
      >
        {src ? (
          <iframe
            ref={quadro}
            key={src}
            src={src}
            title="Prévia da página"
            onLoad={() => {
              setGerando(false);
              if (secaoAtual.current)
                quadro.current?.contentWindow?.postMessage({ secao: secaoAtual.current }, window.location.origin);
            }}
            className="absolute top-0 left-1/2 origin-top border-0 bg-white"
            style={{
              width: largura,
              height: escala ? caixa.h / escala : caixa.h,
              transform: `translateX(-50%) scale(${escala})`,
            }}
          />
        ) : (
          <p className="p-6 text-sm text-apoio">Preparando a prévia…</p>
        )}
      </div>
    </div>
  );
}
