import type { Secao } from "@app/validators";
import { QuestaoAmostra } from "@/app/questao-amostra";
import { Botoes, type Contexto, cores, ImagemSite, Midia, type Tom, temMidia } from "../base";
import { Moldura } from "../moldura";

const ALTURAS = {
  compacta: "",
  media: "",
  alta: "min-h-[min(72svh,760px)] flex items-center",
  tela: "min-h-[calc(100svh-84px)] flex items-center",
} as const;

const ESCURECER = { suave: "bg-floresta/45", media: "bg-floresta/65", forte: "bg-floresta/80" } as const;

// O espaço do banner segue a abertura original (menos em cima: o cabeçalho já respira).
const ESPACOS = {
  compacto: "pt-[clamp(24px,4vw,40px)] pb-[clamp(32px,5vw,56px)]",
  normal: "pt-[clamp(28px,5vw,56px)] pb-[clamp(44px,7vw,80px)]",
  amplo: "pt-[clamp(32px,6vw,72px)] pb-[clamp(56px,8vw,96px)]",
} as const;

export function Hero({
  secao,
  ctx,
  tom: tomFundo,
  nivel,
}: {
  secao: Secao<"hero">;
  ctx: Contexto;
  tom: Tom;
  nivel: 1 | 2;
}) {
  const c = secao.config;
  const a = secao.aparencia;
  const imgFundo = c.imagemFundo ? ctx.dados.midias[c.imagemFundo] : undefined;
  const vidFundo = c.videoFundo ? ctx.dados.midias[c.videoFundo] : undefined;
  const temFundo = imgFundo?.tipo === "IMAGEM" || vidFundo?.tipo === "VIDEO";
  // Sobre foto ou vídeo o texto é sempre claro, com o fundo escurecido (contraste).
  const tom: Tom = temFundo ? "escuro" : tomFundo;
  const centro = c.layout === "centralizado" || c.alinhamento === "centro";
  const Titulo = nivel === 1 ? "h1" : "h2";

  const texto = (
    <div className={`min-w-0 ${centro ? "mx-auto text-center" : ""}`}>
      {c.subtitulo ? (
        <p
          className={`mb-4 text-[15px] font-semibold ${tom === "claro" ? "text-esmeralda" : tom === "escuro" ? "text-dourado" : "text-white"}`}
        >
          {c.subtitulo}
        </p>
      ) : null}
      <Titulo
        className={`site-h1 max-w-[15ch] [overflow-wrap:anywhere] ${centro ? "mx-auto max-w-[20ch]" : ""} ${cores[tom].titulo}`}
      >
        {c.titulo}
      </Titulo>
      {c.descricao ? (
        <p
          className={`site-corpo-g mt-6 max-w-[46ch] whitespace-pre-line ${centro ? "mx-auto" : ""} ${tom === "escuro" ? "text-apoio-escuro" : cores[tom].apoio}`}
        >
          {c.descricao}
        </p>
      ) : null}
      <Botoes botoes={c.botoes} tom={tom} className={`mt-9 ${centro ? "justify-center" : ""}`} />
    </div>
  );

  let lado: React.ReactNode = null;
  if (c.layout === "questao") lado = <QuestaoAmostra />;
  else if (c.layout === "midia" && temMidia(ctx, c.imagemLateral, c.videoLateral, c.videoLateralArquivo))
    lado = (
      <Midia
        ctx={ctx}
        imagem={c.imagemLateral}
        video={c.videoLateral}
        videoArquivo={c.videoLateralArquivo}
        titulo={c.titulo}
        tamanhos="(min-width: 1024px) 520px, 100vw"
        prioridade={nivel === 1}
      />
    );
  else if (c.layout === "colunas" && c.colunaExtra)
    lado = <p className={`site-corpo-g whitespace-pre-line ${cores[tom].apoio}`}>{c.colunaExtra}</p>;

  const comLado = lado !== null && c.layout !== "centralizado";
  const esquerda = c.ladoMidia === "esquerda";

  return (
    <Moldura
      aparencia={temFundo ? { ...a, fundo: "escuro" } : a}
      rotulo={c.titulo}
      espaco={ESPACOS[a.espacamento]}
      fundo={
        temFundo ? (
          <>
            {imgFundo?.tipo === "IMAGEM" ? (
              <ImagemSite midia={imgFundo} preencher decorativa prioridade={nivel === 1} />
            ) : null}
            {vidFundo?.tipo === "VIDEO" ? (
              <video
                src={vidFundo.url}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="absolute inset-0 size-full object-cover motion-reduce:hidden"
              />
            ) : null}
            <div className={`absolute inset-0 ${ESCURECER[c.sobreposicao]}`} />
            {c.gradiente ? (
              <div className="absolute inset-0 bg-gradient-to-r from-floresta via-floresta/60 to-transparent" />
            ) : null}
          </>
        ) : c.gradiente ? (
          <div
            className={`absolute inset-0 bg-gradient-to-br to-transparent ${tom === "claro" ? "from-esmeralda-claro" : "from-white/[0.08]"}`}
          />
        ) : undefined
      }
    >
      {ctx.tema.decoracao === "bolinhas" && tom !== "claro" ? <Bolinhas /> : null}
      <div
        className={`relative grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-12 ${ALTURAS[c.altura]} ${
          comLado
            ? esquerda
              ? "lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]"
              : "lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]"
            : ""
        }`}
      >
        {comLado && esquerda ? <div className="min-w-0 lg:order-first">{lado}</div> : null}
        {texto}
        {comLado && !esquerda ? <div className="min-w-0">{lado}</div> : null}
      </div>
    </Moldura>
  );
}

/** Decoração opcional: bolinhas do cartão-resposta, discretas, num canto. */
function Bolinhas() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-2 right-5 hidden grid-cols-6 gap-2 opacity-25 md:grid"
    >
      {Array.from({ length: 18 }, (_, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: decoração fixa.
          key={i}
          className={`size-2.5 rounded-full ${i === 7 ? "bg-dourado" : "border-[1.5px] border-sobre-escuro"}`}
        />
      ))}
    </div>
  );
}
