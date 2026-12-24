import type { Aparencia } from "@app/validators";
import type { ReactNode } from "react";

const FUNDOS: Record<Aparencia["fundo"], string> = {
  branco: "bg-white text-tinta",
  claro: "bg-papel text-tinta",
  escuro: "bg-floresta text-sobre-escuro",
  acao: "bg-esmeralda text-white",
};
const ESPACOS: Record<Aparencia["espacamento"], string> = {
  compacto: "py-[clamp(32px,5vw,56px)]",
  normal: "py-[clamp(48px,7vw,88px)]",
  amplo: "py-[clamp(56px,8vw,104px)]",
};
const LARGURAS: Record<Aparencia["largura"], string> = {
  estreita: "max-w-3xl",
  normal: "max-w-[var(--site-largura)]",
  total: "max-w-none",
};

/** Fundo, espaço, largura e âncora de uma seção (a aparência comum a todos os tipos). */
export function Moldura({
  aparencia,
  children,
  rotuloId,
  rotulo,
  className = "",
  espaco,
  fundo,
}: {
  aparencia: Aparencia;
  children: ReactNode;
  /** id do título da seção (aria-labelledby). */
  rotuloId?: string;
  /** Nome da seção para leitores de tela, quando ela não tem título visível. */
  rotulo?: string;
  className?: string;
  /** Substitui o espaço padrão (banner principal). */
  espaco?: string;
  /** Camada de fundo (imagem, vídeo, gradiente) atrás do conteúdo, na largura toda. */
  fundo?: ReactNode;
}) {
  return (
    <section
      id={aparencia.ancora || undefined}
      aria-labelledby={rotuloId}
      aria-label={rotuloId ? undefined : rotulo}
      className={`relative scroll-mt-20 ${FUNDOS[aparencia.fundo]} ${espaco ?? ESPACOS[aparencia.espacamento]} ${className}`}
    >
      {fundo ? (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          {fundo}
        </div>
      ) : null}
      <div className={`relative mx-auto min-w-0 px-5 ${LARGURAS[aparencia.largura]}`}>{children}</div>
    </section>
  );
}
