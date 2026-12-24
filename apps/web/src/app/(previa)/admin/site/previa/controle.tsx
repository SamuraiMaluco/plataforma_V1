"use client";

import { useEffect } from "react";

/**
 * Dentro da prévia: os links não saem dela (é só para ver), e o editor pode
 * pedir para rolar até a seção escolhida (postMessage da mesma origem).
 */
export function ControlePrevia() {
  useEffect(() => {
    const clique = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (a && !a.getAttribute("href")?.startsWith("#")) e.preventDefault();
    };
    const mensagem = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || typeof e.data?.secao !== "string") return;
      const alvo = document.querySelector(`[data-secao="${CSS.escape(e.data.secao)}"]`)?.firstElementChild as
        | HTMLElement
        | null
        | undefined;
      if (!alvo) return;
      alvo.scrollIntoView({ block: "start", behavior: e.data.suave ? "smooth" : "auto" });
      alvo.style.outline = "3px solid #7a5c24";
      alvo.style.outlineOffset = "-3px";
      window.setTimeout(() => {
        alvo.style.outline = "";
      }, 1200);
    };
    document.addEventListener("click", clique, true);
    window.addEventListener("message", mensagem);
    window.parent?.postMessage({ previaPronta: true }, window.location.origin);
    return () => {
      document.removeEventListener("click", clique, true);
      window.removeEventListener("message", mensagem);
    };
  }, []);
  return null;
}
