import type { CSSProperties } from "react";

// A bolinha do cartão-resposta: o desenho da plataforma.
// cheia = certa, pronta, concluída; errada = anel vermelho; parcial = em andamento
// (preenchida em fatia); rascunho = meia bolinha ocre; vazia = por fazer.
// A cor nunca é a única pista: quem usa sempre dá um texto ou aria-label junto.

export type EstadoBolinha = "cheia" | "errada" | "parcial" | "rascunho" | "vazia";

export function estadoPorFracao(fracao: number): EstadoBolinha {
  if (fracao >= 1) return "cheia";
  if (fracao <= 0) return "vazia";
  return "parcial";
}

export function Bolinha({
  estado,
  fracao = 0.5,
  tamanho = 30,
  escura = false,
  className = "",
  titulo,
}: {
  estado: EstadoBolinha;
  /** Só para "parcial": quanto já foi feito (0 a 1). */
  fracao?: number;
  tamanho?: number;
  /** Sobre o fundo de tinta usa tons mais claros. */
  escura?: boolean;
  className?: string;
  titulo?: string;
}) {
  // Cores do tema (globals.css): esmeralda no claro, dourado sobre o fundo escuro.
  const cheia = escura ? "var(--color-dourado)" : "var(--color-esmeralda)";
  const vermelho = escura ? "#ff9a85" : "var(--color-erro)";
  const fundo = escura ? "var(--color-oceano)" : "var(--color-cartao)";
  const base = { width: tamanho, height: tamanho };
  let estilo: CSSProperties;
  switch (estado) {
    case "cheia":
      estilo = { ...base, background: cheia };
      break;
    case "errada":
      estilo = { ...base, border: `2.5px solid ${vermelho}` };
      break;
    case "parcial": {
      const graus = Math.round(Math.min(Math.max(fracao, 0.05), 0.95) * 360);
      estilo = {
        ...base,
        border: `2px solid ${cheia}`,
        background: `conic-gradient(${cheia} 0deg ${graus}deg, ${fundo} ${graus}deg 360deg)`,
      };
      break;
    }
    case "rascunho":
      estilo = {
        ...base,
        border: "2px solid var(--color-rascunho)",
        background: "conic-gradient(var(--color-rascunho) 0deg 180deg, transparent 180deg)",
      };
      break;
    default:
      estilo = { ...base, border: `1.5px dashed ${escura ? "var(--color-tinta-apoio)" : "var(--color-desligado)"}` };
  }
  return (
    <span aria-hidden="true" title={titulo} className={`block shrink-0 rounded-full ${className}`} style={estilo} />
  );
}
