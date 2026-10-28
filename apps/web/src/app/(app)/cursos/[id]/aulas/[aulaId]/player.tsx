"use client";

import { useEffect, useRef, useState } from "react";
import { VideoYoutube } from "@/components/video-youtube";
import { EVENTO_TELA_CHEIA } from "../../../../anotacoes/[disciplinaId]/editor-nota";

/**
 * Vídeo que vira janela flutuante quando sai da tela (o aluno rolou para
 * escrever) ou quando a anotação abre em tela cheia. O iframe NUNCA muda de
 * lugar na árvore: só as classes mudam, então o vídeo não recarrega nem para.
 */
export function PlayerAula({ videoId, titulo }: { videoId: string; titulo: string }) {
  const lugar = useRef<HTMLDivElement>(null);
  const [foraDaTela, setForaDaTela] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  // O aluno fechou a janela: fica fechada até o vídeo voltar para a tela.
  const [dispensado, setDispensado] = useState(false);

  useEffect(() => {
    const el = lugar.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      ([entrada]) => {
        const visivel = Boolean(entrada?.isIntersecting);
        setForaDaTela(!visivel);
        if (visivel) setDispensado(false);
      },
      // Flutua quando menos de um terço do vídeo aparece.
      { threshold: 0.35 },
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    const ouvir = (e: Event) => {
      const ligado = Boolean((e as CustomEvent<boolean>).detail);
      setTelaCheia(ligado);
      if (ligado) setDispensado(false);
    };
    window.addEventListener(EVENTO_TELA_CHEIA, ouvir);
    return () => window.removeEventListener(EVENTO_TELA_CHEIA, ouvir);
  }, []);

  const flutuando = (foraDaTela || telaCheia) && !dispensado;
  // Janela: até 380 px, e no celular 64% da largura, para não cobrir o que o aluno escreve.

  return (
    // O lugar guarda o espaço do vídeo na página enquanto ele flutua.
    <div ref={lugar} className="aspect-video w-full rounded-lg bg-black/90">
      <div
        data-flutuando={flutuando ? "sim" : undefined}
        className={
          flutuando
            ? "fixed right-4 bottom-4 z-[60] w-[min(380px,64vw)] overflow-hidden rounded-lg bg-black shadow-[0_12px_40px_rgb(15_27_45/0.45)]"
            : "h-full w-full"
        }
      >
        <VideoYoutube videoId={videoId} titulo={titulo} className={flutuando ? "rounded-none" : "h-full"} />
        {flutuando ? (
          <div className="flex items-center justify-between gap-2 bg-[#0f1b2d] px-2 py-1 text-[12px] text-white/85">
            {telaCheia ? (
              <span className="px-1">Vídeo da aula</span>
            ) : (
              <button
                type="button"
                onClick={() => lugar.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
                className="min-h-8 rounded px-2 font-medium hover:bg-white/10 hover:text-white"
              >
                Voltar ao vídeo
              </button>
            )}
            <button
              type="button"
              onClick={() => setDispensado(true)}
              aria-label="Fechar janela do vídeo"
              title="Fechar janela"
              className="flex size-8 items-center justify-center rounded text-base hover:bg-white/10 hover:text-white"
            >
              ×
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
