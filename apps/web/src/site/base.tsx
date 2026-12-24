import { type Aparencia, ehLinkExterno, type Tema, urlVideoIncorporavel } from "@app/validators";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { DadosSite, MidiaPublica } from "@/lib/site";

// Peças comuns do renderizador do site. Tudo aqui vem de valores já validados
// (validators/site): nenhum HTML, CSS ou script vindo do painel chega à página.

/** Tom do fundo da seção: decide as cores de texto e de botão (contraste). */
export type Tom = "claro" | "escuro" | "acao";

export type Contexto = {
  tema: Tema;
  dados: DadosSite;
  /** Horário da requisição (campanhas programadas). */
  agora: Date;
  /** Na prévia do editor: avisa o que ficaria escondido no site. */
  previa: boolean;
};

export const tomDoFundo = (fundo: Aparencia["fundo"]): Tom =>
  fundo === "escuro" ? "escuro" : fundo === "acao" ? "acao" : "claro";

export const cores = {
  claro: {
    titulo: "text-tinta",
    texto: "text-tinta",
    apoio: "text-apoio-estudo",
    link: "text-esmeralda",
    borda: "border-papel-borda",
  },
  escuro: {
    titulo: "text-white",
    texto: "text-sobre-escuro",
    apoio: "text-apoio-escuro",
    link: "text-dourado",
    borda: "border-white/15",
  },
  acao: {
    titulo: "text-white",
    texto: "text-white",
    apoio: "text-white",
    link: "text-white",
    borda: "border-white/25",
  },
} as const;

/** Cartão conforme a identidade (borda, sombra ou plano) e o fundo da seção. */
export function classeCartao(tema: Tema, tom: Tom, fundo?: Aparencia["fundo"]): string {
  if (tom !== "claro") return "site-cartao border border-white/15 bg-white/[0.06]";
  if (tema.cartoes === "sombra") return "site-cartao bg-white shadow-[var(--site-sombra)]";
  if (tema.cartoes === "plano") return `site-cartao ${fundo === "claro" ? "bg-white" : "bg-papel"}`;
  return "site-cartao border border-papel-borda bg-white";
}

// --- Botões e links ---------------------------------------------------------

const BASE_BOTAO =
  "site-botao inline-flex max-w-full items-center justify-center gap-2 text-center font-semibold [overflow-wrap:anywhere] transition";
const TAMANHOS_BOTAO = {
  g: "min-h-12 px-7 text-base",
  m: "min-h-11 px-6 text-[15px]",
  p: "min-h-10 px-5 text-[15px]",
} as const;

const ESTILOS_BOTAO: Record<Tom, Record<"principal" | "secundario", string>> = {
  claro: {
    principal: "bg-esmeralda text-white hover:bg-esmeralda-escuro",
    secundario: "border-[1.5px] border-borda-forte bg-white text-tinta hover:border-tinta",
  },
  escuro: {
    principal: "bg-dourado text-floresta hover:bg-dourado-claro",
    secundario: "border-[1.5px] border-white/35 text-sobre-escuro hover:border-white/70",
  },
  acao: {
    principal: "bg-white text-esmeralda hover:bg-esmeralda-claro",
    secundario: "border-[1.5px] border-white/60 text-white hover:border-white",
  },
};

export function LinkSite({
  href,
  className,
  children,
  rotulo,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  rotulo?: string;
}) {
  if (ehLinkExterno(href)) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer" aria-label={rotulo}>
        {children}
        <span className="sr-only"> (abre em outra aba)</span>
      </a>
    );
  }
  // Âncoras, telefone e e-mail em <a> comum; caminhos internos pelo roteador.
  if (!href.startsWith("/")) {
    return (
      <a href={href} className={className} aria-label={rotulo}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href as Route} className={className} aria-label={rotulo}>
      {children}
    </Link>
  );
}

export function BotaoSite({
  texto,
  href,
  estilo = "principal",
  tom,
  tamanho = "g",
  className = "",
}: {
  texto: string;
  href: string;
  estilo?: "principal" | "secundario";
  tom: Tom;
  tamanho?: keyof typeof TAMANHOS_BOTAO;
  className?: string;
}) {
  if (!texto || !href) return null;
  return (
    <LinkSite
      href={href}
      className={`${BASE_BOTAO} ${TAMANHOS_BOTAO[tamanho]} ${ESTILOS_BOTAO[tom][estilo]} ${className}`}
    >
      {texto}
    </LinkSite>
  );
}

export function Botoes({
  botoes,
  tom,
  className = "",
}: {
  botoes: { texto: string; href: string; estilo: "principal" | "secundario" }[];
  tom: Tom;
  className?: string;
}) {
  const validos = botoes.filter((b) => b.texto && b.href);
  if (!validos.length) return null;
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {validos.map((b, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: dois botões podem ter o mesmo destino; a ordem é a do cadastro.
        <BotaoSite key={`${b.href}-${i}`} {...b} tom={tom} />
      ))}
    </div>
  );
}

// --- Títulos ----------------------------------------------------------------

export function TituloSecao({
  children,
  tom,
  nivel = 2,
  className = "",
  id,
}: {
  children: ReactNode;
  tom: Tom;
  nivel?: 1 | 2;
  className?: string;
  id?: string;
}) {
  const Tag = nivel === 1 ? "h1" : "h2";
  return (
    <Tag id={id} className={`${nivel === 1 ? "site-h1" : "site-h2"} ${cores[tom].titulo} ${className}`}>
      {children}
    </Tag>
  );
}

// --- Imagens e vídeos -----------------------------------------------------

const RECORTES = {
  original: undefined,
  auto: undefined,
  "16:9": "16 / 9",
  "4:3": "4 / 3",
  "1:1": "1 / 1",
  "9:16": "9 / 16",
} as const;
export type Recorte = keyof typeof RECORTES;

/**
 * Imagem da biblioteca: largura e altura reais (sem pulo de layout), versões
 * menores para telas pequenas, carregamento sob demanda (exceto no topo) e o
 * ponto de foco escolhido quando a imagem é recortada.
 */
export function ImagemSite({
  midia,
  tamanhos = "100vw",
  className = "",
  recorte = "original",
  prioridade = false,
  decorativa = false,
  preencher = false,
}: {
  midia: MidiaPublica;
  tamanhos?: string;
  className?: string;
  recorte?: Recorte;
  prioridade?: boolean;
  decorativa?: boolean;
  /** Cobre o contêiner (fundo): o contêiner define o tamanho. */
  preencher?: boolean;
}) {
  const proporcao = RECORTES[recorte];
  const srcSet = midia.variantes.length
    ? [
        ...midia.variantes.map((v) => `${v.url} ${v.largura}w`),
        ...(midia.largura ? [`${midia.url} ${midia.largura}w`] : []),
      ].join(", ")
    : undefined;
  const estilo: CSSProperties = {
    objectPosition: `${midia.focoX}% ${midia.focoY}%`,
    ...(proporcao && !preencher ? { aspectRatio: proporcao, objectFit: "cover" } : {}),
  };
  return (
    // biome-ignore lint/performance/noImgElement: imagens da biblioteca já saem otimizadas (sharp) com srcset próprio.
    <img
      src={midia.url}
      srcSet={srcSet}
      sizes={srcSet ? tamanhos : undefined}
      width={midia.largura ?? undefined}
      height={midia.altura ?? undefined}
      alt={decorativa ? "" : midia.alt}
      loading={prioridade ? "eager" : "lazy"}
      fetchPriority={prioridade ? "high" : undefined}
      decoding="async"
      style={estilo}
      className={`${preencher ? "absolute inset-0 size-full object-cover" : "block h-auto w-full"} ${className}`}
    />
  );
}

/** Vídeo do YouTube ou do Vimeo, montado a partir do link já validado. */
export function VideoIncorporado({ url, titulo, className = "" }: { url: string; titulo: string; className?: string }) {
  const v = urlVideoIncorporavel(url);
  if (!v) return null;
  return (
    <div
      className={`overflow-hidden rounded-[var(--site-raio)] bg-black ${className}`}
      style={{ aspectRatio: v.vertical ? "9 / 16" : "16 / 9" }}
    >
      <iframe
        src={v.src}
        title={titulo ? `Vídeo: ${titulo}` : "Vídeo"}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        className="size-full border-0"
      />
    </div>
  );
}

export function VideoArquivo({
  midia,
  titulo,
  className = "",
  poster,
}: {
  midia: MidiaPublica;
  titulo: string;
  className?: string;
  poster?: string;
}) {
  return (
    // biome-ignore lint/a11y/useMediaCaption: vídeo enviado pelo admin; a legenda escrita fica na própria seção.
    <video
      src={midia.url}
      controls
      preload="metadata"
      playsInline
      poster={poster}
      aria-label={titulo || midia.alt || "Vídeo"}
      width={midia.largura ?? undefined}
      height={midia.altura ?? undefined}
      className={`block h-auto w-full rounded-[var(--site-raio)] bg-black ${className}`}
    />
  );
}

/** Há mídia de verdade para mostrar (a escolhida pode ter sido apagada da biblioteca)? */
export function temMidia(ctx: Contexto, imagem: string | null, video: string, videoArquivo: string | null): boolean {
  if (video && urlVideoIncorporavel(video)) return true;
  if (videoArquivo && ctx.dados.midias[videoArquivo]?.tipo === "VIDEO") return true;
  return !!imagem && ctx.dados.midias[imagem]?.tipo === "IMAGEM";
}

/** Imagem, vídeo enviado ou vídeo do YouTube/Vimeo (o que estiver preenchido). */
export function Midia({
  ctx,
  imagem,
  video,
  videoArquivo,
  titulo,
  recorte = "original",
  tamanhos,
  prioridade,
  className = "",
}: {
  ctx: Contexto;
  imagem: string | null;
  video: string;
  videoArquivo: string | null;
  titulo: string;
  recorte?: Recorte;
  tamanhos?: string;
  prioridade?: boolean;
  className?: string;
}) {
  if (video) return <VideoIncorporado url={video} titulo={titulo} className={className} />;
  const arquivo = videoArquivo ? ctx.dados.midias[videoArquivo] : undefined;
  if (arquivo?.tipo === "VIDEO") return <VideoArquivo midia={arquivo} titulo={titulo} className={className} />;
  const img = imagem ? ctx.dados.midias[imagem] : undefined;
  if (img?.tipo === "IMAGEM")
    return (
      <ImagemSite
        midia={img}
        recorte={recorte}
        tamanhos={tamanhos}
        prioridade={prioridade}
        className={`rounded-[var(--site-raio)] ${className}`}
      />
    );
  return null;
}

// --- Aviso só na prévia ----------------------------------------------------

export function AvisoPrevia({ ctx, children }: { ctx: Contexto; children: ReactNode }) {
  if (!ctx.previa) return null;
  return (
    <div className="mx-auto my-4 max-w-[var(--site-largura)] px-5">
      <p className="rounded-xl border-2 border-dashed border-rascunho/60 bg-rascunho-claro px-4 py-3 text-[14px] text-rascunho">
        {children}
      </p>
    </div>
  );
}

export const plural = (n: number, um: string, varios: string) =>
  `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;
