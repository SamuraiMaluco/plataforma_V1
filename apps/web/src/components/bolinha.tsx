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
  const azul = escura ? "#6f8cff" : "#2348c7";
  const vermelho = escura ? "#ff8a70" : "#c23a22";
  const fundo = escura ? "#13203a" : "#ffffff";
  const base = { width: tamanho, height: tamanho };
  let estilo: CSSProperties;
  switch (estado) {
    case "cheia":
      estilo = { ...base, background: azul };
      break;
    case "errada":
      estilo = { ...base, border: `2.5px solid ${vermelho}` };
      break;
    case "parcial": {
      const graus = Math.round(Math.min(Math.max(fracao, 0.05), 0.95) * 360);
      estilo = {
        ...base,
        border: `2px solid ${azul}`,
        background: `conic-gradient(${azul} 0deg ${graus}deg, ${fundo} ${graus}deg 360deg)`,
      };
      break;
    }
    case "rascunho":
      estilo = {
        ...base,
        border: "2px solid #8a6a00",
        background: "conic-gradient(#8a6a00 0deg 180deg, transparent 180deg)",
      };
      break;
    default:
      estilo = { ...base, border: `1.5px dashed ${escura ? "#6b7a99" : "#9aa6bf"}` };
  }
  return (
    <span aria-hidden="true" title={titulo} className={`block shrink-0 rounded-full ${className}`} style={estilo} />
  );
}
