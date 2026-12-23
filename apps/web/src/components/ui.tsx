import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { NOME_APP } from "@/lib/marca";

// Peças visuais básicas. Regra da casa: um botão primário por área da tela;
// o resto é secundário ou texto.

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 font-semibold transition disabled:cursor-not-allowed disabled:opacity-55";
const variantes = {
  primario: "bg-foco text-white hover:bg-foco-escuro",
  secundario: "border-[1.5px] border-borda-forte bg-cartao text-tinta hover:border-tinta",
  texto: "px-3 text-foco hover:bg-foco-claro",
  // Só sobre fundo escuro (topo, faixas, molduras): dourado não tem contraste no claro.
  destaque: "bg-dourado text-floresta hover:bg-dourado-claro",
  "contorno-escuro": "border-[1.5px] border-white/35 text-sobre-escuro hover:border-white/70",
} as const;
type Variante = keyof typeof variantes;

export function Botao({
  variante = "primario",
  className = "",
  ...props
}: ComponentProps<"button"> & { variante?: Variante }) {
  return <button className={`${base} ${variantes[variante]} ${className}`} {...props} />;
}

export function BotaoLink({
  variante = "primario",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link className={`${base} ${variantes[variante]} ${className}`} {...props} />;
}

export function Cartao({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-cartao border border-borda bg-cartao shadow-cartao ${className}`} {...props} />;
}

type ExtrasDeCampo = { rotulo: string; erro?: string; dica?: string; id: string; className?: string };

const estiloEntrada = (erro?: string) =>
  `rounded-xl border-[1.5px] bg-cartao px-3.5 text-[15px] outline-none transition placeholder:text-secundario/70 focus:border-foco focus:ring-3 focus:ring-foco/15 ${
    erro ? "border-erro" : "border-borda-forte"
  }`;

/** Rótulo + controle + erro ou dica, com os ids de acessibilidade ligados. */
function Moldura({
  rotulo,
  erro,
  dica,
  id,
  className = "",
  children,
}: ExtrasDeCampo & { children: (aria: { "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode }) {
  const idAjuda = erro ? `${id}-erro` : dica ? `${id}-dica` : undefined;
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold">
        {rotulo}
      </label>
      {children({ "aria-invalid": erro ? true : undefined, "aria-describedby": idAjuda })}
      {erro ? (
        <p id={`${id}-erro`} className="text-sm text-erro">
          {erro}
        </p>
      ) : dica ? (
        <p id={`${id}-dica`} className="text-sm text-secundario">
          {dica}
        </p>
      ) : null}
    </div>
  );
}

export function Campo({ rotulo, erro, dica, id, className, ...props }: ComponentProps<"input"> & ExtrasDeCampo) {
  return (
    <Moldura rotulo={rotulo} erro={erro} dica={dica} id={id} className={className}>
      {(aria) => <input id={id} className={`min-h-11 ${estiloEntrada(erro)}`} {...aria} {...props} />}
    </Moldura>
  );
}

export function Seletor({
  rotulo,
  erro,
  dica,
  id,
  className,
  children,
  ...props
}: ComponentProps<"select"> & ExtrasDeCampo) {
  return (
    <Moldura rotulo={rotulo} erro={erro} dica={dica} id={id} className={className}>
      {(aria) => (
        <select id={id} className={`min-h-11 ${estiloEntrada(erro)}`} {...aria} {...props}>
          {children}
        </select>
      )}
    </Moldura>
  );
}

export function AreaTexto({
  rotulo,
  erro,
  dica,
  id,
  className,
  serifa = false,
  ...props
}: ComponentProps<"textarea"> & ExtrasDeCampo & { serifa?: boolean }) {
  return (
    <Moldura rotulo={rotulo} erro={erro} dica={dica} id={id} className={className}>
      {(aria) => (
        <textarea
          id={id}
          className={`min-h-24 py-2.5 leading-relaxed ${serifa ? "font-serif text-base" : ""} ${estiloEntrada(erro)}`}
          {...aria}
          {...props}
        />
      )}
    </Moldura>
  );
}

/** Selo de status. A cor nunca é a única pista: o texto está sempre lá. */
export function Selo({
  tom = "neutro",
  children,
}: {
  tom?: "neutro" | "foco" | "acerto" | "erro";
  children: ReactNode;
}) {
  const tons = {
    neutro: "bg-trilho text-apoio",
    foco: "bg-foco-claro text-foco",
    acerto: "bg-acerto-claro text-acerto",
    erro: "bg-erro-claro text-erro",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${tons[tom]}`}>
      {children}
    </span>
  );
}

export function Aviso({ tipo, children }: { tipo: "erro" | "sucesso"; children: ReactNode }) {
  const estilo =
    tipo === "erro" ? "border-erro/30 bg-erro-claro text-erro" : "border-acerto/30 bg-acerto-claro text-acerto";
  return (
    <div role={tipo === "erro" ? "alert" : "status"} className={`rounded-2xl border px-4 py-3 text-sm ${estilo}`}>
      {children}
    </div>
  );
}

/** Marca: seis bolinhas de cartão-resposta, uma preenchida e uma marcada a marca-texto. */
export function Marca({ claro = false }: { claro?: boolean }) {
  // claro = sobre fundo escuro: bolinhas em papel e destaque dourado.
  // Sobre fundo claro: tinta e destaque em esmeralda (dourado não tem contraste no claro).
  const escuro = claro;
  const cheia = escuro ? "bg-sobre-escuro" : "bg-tinta";
  const vazia = escuro ? "border-[1.5px] border-apoio-escuro/60" : "border-[1.5px] border-borda-forte";
  const destaque = escuro ? "bg-dourado" : "bg-esmeralda";
  return (
    <span className="flex items-center gap-2.5">
      <span aria-hidden="true" className="grid grid-cols-3 gap-[3px]">
        <span className={`size-2 rounded-full ${cheia}`} />
        <span className={`size-2 rounded-full ${vazia}`} />
        <span className={`size-2 rounded-full ${vazia}`} />
        <span className={`size-2 rounded-full ${vazia}`} />
        <span className={`size-2 rounded-full ${destaque}`} />
        <span className={`size-2 rounded-full ${vazia}`} />
      </span>
      <span className="text-lg font-bold tracking-[-0.01em]">{NOME_APP}</span>
    </span>
  );
}
