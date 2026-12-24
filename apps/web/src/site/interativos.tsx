"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

// As únicas partes do site com JavaScript no navegador: carrossel, contagem
// regressiva e contadores. Todas funcionam sem JS (conteúdo já vem no HTML) e
// respeitam quem pediu menos movimento.

const menosMovimento = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Faixa que rola para o lado (só ela; a página não), com botões e teclado. */
export function Carrossel({
  rotulo,
  children,
  tom,
}: {
  rotulo: string;
  children: ReactNode;
  tom: "claro" | "escuro" | "acao";
}) {
  const faixa = useRef<HTMLUListElement>(null);
  const [pontas, setPontas] = useState({ inicio: true, fim: false });
  useEffect(() => {
    const el = faixa.current;
    if (!el) return;
    const medir = () =>
      setPontas({ inicio: el.scrollLeft <= 4, fim: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 });
    medir();
    el.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    return () => {
      el.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
    };
  }, []);
  const rolar = (sentido: 1 | -1) => {
    const el = faixa.current;
    if (!el) return;
    el.scrollBy({ left: sentido * el.clientWidth * 0.85, behavior: menosMovimento() ? "auto" : "smooth" });
  };
  const botao =
    tom === "claro"
      ? "border-borda-forte bg-white text-tinta hover:border-tinta"
      : "border-white/40 text-white hover:border-white";
  return (
    <section aria-roledescription="carrossel" aria-label={rotulo} className="min-w-0">
      <ul
        ref={faixa}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a faixa rola pelo teclado (setas) quando focada.
        tabIndex={0}
        className="site-carrossel flex snap-x snap-mandatory gap-5 overflow-x-auto overscroll-x-contain pb-3 [scrollbar-width:thin]"
      >
        {children}
      </ul>
      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={() => rolar(-1)}
          disabled={pontas.inicio}
          aria-label="Anteriores"
          className={`flex size-11 items-center justify-center rounded-full border-[1.5px] transition disabled:opacity-35 ${botao}`}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          onClick={() => rolar(1)}
          disabled={pontas.fim}
          aria-label="Próximos"
          className={`flex size-11 items-center justify-center rounded-full border-[1.5px] transition disabled:opacity-35 ${botao}`}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
    </section>
  );
}

/** Contagem regressiva até o fim da campanha. Sem JS, fica só a data escrita. */
export function Contagem({ fim, rotuloFim }: { fim: string; rotuloFim: string }) {
  const [restante, setRestante] = useState<number | null>(null);
  useEffect(() => {
    const alvo = new Date(fim).getTime();
    const passo = () => setRestante(Math.max(0, alvo - Date.now()));
    passo();
    const t = window.setInterval(passo, 1000);
    return () => window.clearInterval(t);
  }, [fim]);
  if (restante === null) return <p className="text-[15px] font-semibold">Até {rotuloFim}</p>;
  if (restante === 0) return <p className="text-[15px] font-semibold">Encerrado</p>;
  const s = Math.floor(restante / 1000);
  const partes = [
    [Math.floor(s / 86400), "dias", "dia"],
    [Math.floor((s % 86400) / 3600), "horas", "hora"],
    [Math.floor((s % 3600) / 60), "min", "min"],
    [s % 60, "s", "s"],
  ] as const;
  return (
    <div>
      <p className="sr-only">Termina em {rotuloFim}.</p>
      <ol aria-hidden="true" className="flex flex-wrap gap-2">
        {partes.map(([n, varios, um]) => (
          <li key={varios} className="min-w-16 rounded-xl bg-black/15 px-3 py-2 text-center">
            <span className="block font-editorial text-[26px] font-semibold leading-none tabular-nums">
              {String(n).padStart(2, "0")}
            </span>
            <span className="text-[12px]">{n === 1 ? um : varios}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Número que conta até o valor quando aparece na tela. O HTML já traz o valor final. */
export function Contador({ valor, texto, animar }: { valor: number; texto: string; animar: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [atual, setAtual] = useState<string>(texto);
  useEffect(() => {
    const el = ref.current;
    if (!animar || !el || menosMovimento() || !("IntersectionObserver" in window)) return;
    const casas = Number.isInteger(valor) ? 0 : 1;
    const formatar = (n: number) =>
      texto.replace(
        /[\d.,]+/,
        n.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas }),
      );
    let quadro = 0;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        obs.disconnect();
        const inicio = performance.now();
        const passo = (t: number) => {
          const p = Math.min(1, (t - inicio) / 1100);
          setAtual(formatar(valor * (1 - (1 - p) ** 3)));
          if (p < 1) quadro = requestAnimationFrame(passo);
        };
        quadro = requestAnimationFrame(passo);
      },
      { threshold: 0.4 },
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      cancelAnimationFrame(quadro);
    };
  }, [animar, valor, texto]);
  return (
    <span ref={ref} className="tabular-nums">
      {atual}
    </span>
  );
}
