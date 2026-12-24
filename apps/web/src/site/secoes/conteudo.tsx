import type { Secao } from "@app/validators";
import {
  AvisoPrevia,
  Botoes,
  type Contexto,
  classeCartao,
  cores,
  ImagemSite,
  LinkSite,
  Midia,
  type Recorte,
  TituloSecao,
  type Tom,
  temMidia,
} from "../base";
import { Icone } from "../icones";
import { Carrossel } from "../interativos";
import { Moldura } from "../moldura";
import { TextoRico, temTexto } from "../rico";
import { VinhetaAula, VinhetaDesempenho, VinhetaQuestao, VinhetaSimulado } from "../vinhetas";

type P<T extends Secao["tipo"]> = { secao: Secao<T>; ctx: Contexto; tom: Tom };

const COLUNAS = {
  "2": "sm:grid-cols-2",
  "3": "sm:grid-cols-2 lg:grid-cols-3",
  "4": "min-[420px]:grid-cols-2 lg:grid-cols-4",
} as const;

// --- Texto -------------------------------------------------------------------

export function Texto({ secao, ctx, tom }: P<"texto">) {
  const c = secao.config;
  if (!c.titulo && !temTexto(c.conteudo))
    return <AvisoPrevia ctx={ctx}>Seção de texto vazia: não aparece no site.</AvisoPrevia>;
  const id = `t-${secao.id}`;
  const centro = c.alinhamento === "centro";
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Texto">
      <div className={centro ? "text-center" : ""}>
        {c.titulo ? (
          <TituloSecao tom={tom} id={id}>
            {c.titulo}
          </TituloSecao>
        ) : null}
        <TextoRico doc={c.conteudo} tom={tom} className={`${c.titulo ? "mt-5" : ""} ${centro ? "mx-auto" : ""}`} />
      </div>
    </Moldura>
  );
}

// --- Imagem ou vídeo --------------------------------------------------------

export function MidiaSecao({ secao, ctx, tom }: P<"midia">) {
  const c = secao.config;
  const conteudo = (
    <Midia
      ctx={ctx}
      imagem={c.imagem}
      video={c.video}
      videoArquivo={c.videoArquivo}
      titulo={c.titulo || c.legenda}
      recorte={c.proporcao as Recorte}
      tamanhos="(min-width: 1200px) 1152px, 100vw"
    />
  );
  if (!temMidia(ctx, c.imagem, c.video, c.videoArquivo))
    return <AvisoPrevia ctx={ctx}>Seção de imagem ou vídeo sem mídia escolhida: não aparece no site.</AvisoPrevia>;
  const id = `t-${secao.id}`;
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo={c.legenda || "Mídia"}>
      {c.titulo ? (
        <TituloSecao tom={tom} id={id} className="mb-8">
          {c.titulo}
        </TituloSecao>
      ) : null}
      <figure className={c.proporcao === "9:16" ? "mx-auto max-w-sm" : ""}>
        {conteudo}
        {c.legenda ? <figcaption className={`mt-3 text-[14px] ${cores[tom].apoio}`}>{c.legenda}</figcaption> : null}
      </figure>
    </Moldura>
  );
}

// --- Texto com imagem ou vídeo ---------------------------------------------

export function TextoMidia({ secao, ctx, tom }: P<"textoMidia">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const comMidia = temMidia(ctx, c.imagem, c.video, c.videoArquivo);
  const esquerda = c.lado === "esquerda";
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={id}>
      <div
        className={`grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-10 ${comMidia ? "lg:grid-cols-2" : ""}`}
      >
        <div className={`min-w-0 ${esquerda ? "lg:order-last" : ""}`}>
          <TituloSecao tom={tom} id={id}>
            {c.titulo}
          </TituloSecao>
          <TextoRico doc={c.conteudo} tom={tom} className="mt-5" />
          <Botoes botoes={c.botoes} tom={tom} className="mt-8" />
        </div>
        {comMidia ? (
          <div className="min-w-0">
            <Midia
              ctx={ctx}
              imagem={c.imagem}
              video={c.video}
              videoArquivo={c.videoArquivo}
              titulo={c.titulo}
              tamanhos="(min-width: 1024px) 50vw, 100vw"
            />
          </div>
        ) : null}
      </div>
    </Moldura>
  );
}

// --- Galeria ------------------------------------------------------------------

export function Galeria({ secao, ctx, tom }: P<"galeria">) {
  const c = secao.config;
  const imagens = c.imagens
    .map((i) => ({ ...i, m: i.imagem ? ctx.dados.midias[i.imagem] : undefined }))
    .filter((i) => i.m?.tipo === "IMAGEM");
  if (!imagens.length) return <AvisoPrevia ctx={ctx}>Galeria sem imagens: não aparece no site.</AvisoPrevia>;
  const id = `t-${secao.id}`;
  const recorte = (c.proporcao === "original" ? "original" : c.proporcao) as Recorte;
  const figura = (i: (typeof imagens)[number], tamanhos: string) =>
    i.m ? (
      <figure className="min-w-0">
        <ImagemSite midia={i.m} recorte={recorte} tamanhos={tamanhos} className="rounded-[var(--site-raio)]" />
        {i.legenda ? <figcaption className={`mt-2 text-[14px] ${cores[tom].apoio}`}>{i.legenda}</figcaption> : null}
      </figure>
    ) : null;
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Galeria">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id} className="mb-8">
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.layout === "carrossel" ? (
        <Carrossel rotulo={c.titulo || "Galeria"} tom={tom}>
          {imagens.map((i, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
            <li key={n} className="w-[min(86%,460px)] shrink-0 snap-start">
              {figura(i, "460px")}
            </li>
          ))}
        </Carrossel>
      ) : (
        <ul className={`grid grid-cols-[minmax(0,1fr)] gap-5 ${COLUNAS[c.colunas]}`}>
          {imagens.map((i, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
            <li key={n} className="min-w-0">
              {figura(
                i,
                `(min-width: 1024px) ${Math.round(100 / Number(c.colunas))}vw, (min-width: 640px) 50vw, 100vw`,
              )}
            </li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}

// --- Cartões, diferenciais e ícones --------------------------------------

export function Cartoes({ secao, ctx, tom }: P<"cartoes">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const cor = cores[tom];
  const icone = tom === "claro" ? "bg-esmeralda-claro text-esmeralda" : "bg-white/10 text-dourado";
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Destaques">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.descricao ? <p className={`mt-3 max-w-[60ch] whitespace-pre-line ${cor.apoio}`}>{c.descricao}</p> : null}
      <ul
        className={`grid grid-cols-[minmax(0,1fr)] ${c.titulo || c.descricao ? "mt-10" : ""} ${
          c.layout === "lista" ? "max-w-3xl gap-0" : `gap-5 ${COLUNAS[c.colunas]}`
        }`}
      >
        {c.itens.map((item, n) => {
          const corpo = (
            <>
              <span className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${icone}`}>
                <Icone nome={item.icone} />
              </span>
              <span className="min-w-0">
                <span className={`block text-[18px] font-semibold leading-snug [overflow-wrap:anywhere] ${cor.titulo}`}>
                  {item.titulo}
                </span>
                {item.texto ? (
                  <span className={`mt-1.5 block whitespace-pre-line leading-[1.6] ${cor.apoio}`}>{item.texto}</span>
                ) : null}
              </span>
            </>
          );
          const caixa =
            c.layout === "cartoes"
              ? `flex h-full flex-col gap-4 p-6 ${classeCartao(ctx.tema, tom, secao.aparencia.fundo)}`
              : c.layout === "lista"
                ? `flex gap-4 border-t py-6 ${cor.borda}`
                : "flex flex-col gap-4";
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
            <li key={n} className="min-w-0">
              {item.href ? (
                <LinkSite
                  href={item.href}
                  className={`${caixa} transition hover:-translate-y-0.5 motion-reduce:hover:translate-y-0`}
                >
                  {corpo}
                </LinkSite>
              ) : (
                <div className={caixa}>{corpo}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Moldura>
  );
}

// --- Como é estudar (com as ilustrações da interface) --------------------

const VINHETAS = {
  aula: <VinhetaAula />,
  questao: <VinhetaQuestao />,
  simulado: <VinhetaSimulado />,
  desempenho: <VinhetaDesempenho />,
};

export function Recursos({ secao, tom }: P<"recursos">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const cor = cores[tom];
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Como funciona">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id} className="max-w-[20ch]">
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.descricao ? (
        <p className={`mt-4 max-w-[56ch] whitespace-pre-line text-[17px] leading-[1.6] ${cor.apoio}`}>{c.descricao}</p>
      ) : null}
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-14 md:grid-cols-2">
        {c.itens.map((r, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
          <article key={n} className="min-w-0">
            <div
              aria-hidden="true"
              className="flex h-44 items-center justify-center overflow-hidden rounded-[var(--site-raio)] bg-white text-floresta"
            >
              {VINHETAS[r.ilustracao]}
            </div>
            <h3 className={`site-h3 mt-5 [overflow-wrap:anywhere] ${cor.titulo}`}>{r.titulo}</h3>
            {r.texto ? (
              <p className={`mt-2 max-w-[52ch] whitespace-pre-line leading-[1.6] ${cor.apoio}`}>{r.texto}</p>
            ) : null}
          </article>
        ))}
      </div>
    </Moldura>
  );
}

// --- Perguntas frequentes ---------------------------------------------------

export function Perguntas({ secao, tom }: P<"perguntas">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const cor = cores[tom];
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Perguntas frequentes">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      <div className={`mt-8 border-b ${cor.borda}`}>
        {c.itens.map((item, n) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
          <details key={n} className={`group border-t ${cor.borda}`}>
            <summary
              className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[17px] font-semibold [overflow-wrap:anywhere] ${cor.titulo} [&::-webkit-details-marker]:hidden`}
            >
              {item.pergunta}
              <span aria-hidden="true" className="shrink-0 text-[22px] leading-none transition group-open:rotate-45">
                +
              </span>
            </summary>
            <div className="pb-5">
              <TextoRico doc={item.resposta} tom={tom} />
            </div>
          </details>
        ))}
      </div>
    </Moldura>
  );
}

// --- Chamada para ação -------------------------------------------------------

export function Chamada({ secao, tom }: P<"chamada">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={id}>
      <div className="flex flex-wrap items-center justify-between gap-8">
        <div className="min-w-0">
          <h2 id={id} className={`site-h2-chamada max-w-[22ch] [overflow-wrap:anywhere] ${cores[tom].titulo}`}>
            {c.titulo}
          </h2>
          {c.texto ? (
            <p className={`mt-3 ${tom === "escuro" ? "text-apoio-escuro" : cores[tom].apoio}`}>{c.texto}</p>
          ) : null}
        </div>
        <Botoes botoes={c.botoes} tom={tom} />
      </div>
    </Moldura>
  );
}

// --- Redes sociais -----------------------------------------------------------

const NOMES_REDE: Record<string, string> = {
  instagram: "Instagram",
  youtube: "YouTube",
  tiktok: "TikTok",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  x: "X (Twitter)",
  whatsapp: "WhatsApp",
  telegram: "Telegram",
  site: "Site",
};

export function Redes({ secao, tom }: P<"redes">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const borda = tom === "claro" ? "border-borda-forte hover:border-tinta" : "border-white/35 hover:border-white/80";
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Redes sociais">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      <ul className={`flex flex-wrap gap-3 ${c.titulo ? "mt-6" : ""}`}>
        {c.links.map((l) => (
          <li key={l.href}>
            <LinkSite
              href={l.href}
              className={`site-botao inline-flex min-h-11 items-center border-[1.5px] px-5 font-semibold transition ${borda} ${cores[tom].titulo}`}
            >
              {NOMES_REDE[l.rede] ?? l.rede}
            </LinkSite>
          </li>
        ))}
      </ul>
    </Moldura>
  );
}

// --- Contato -------------------------------------------------------------------

export function Contato({ secao, ctx, tom }: P<"contato">) {
  const c = secao.config;
  const id = `t-${secao.id}`;
  const cor = cores[tom];
  const digitos = c.whatsapp.replace(/\D/g, "");
  const itens = [
    c.email ? { rotulo: "E-mail", valor: c.email, href: `mailto:${c.email}` } : null,
    c.telefone ? { rotulo: "Telefone", valor: c.telefone, href: `tel:${c.telefone.replace(/[^\d+]/g, "")}` } : null,
    digitos
      ? {
          rotulo: "WhatsApp",
          valor: c.whatsapp,
          href: `https://wa.me/${digitos.length <= 11 ? `55${digitos}` : digitos}`,
        }
      : null,
    c.endereco ? { rotulo: "Endereço", valor: c.endereco, href: "" } : null,
    c.horario ? { rotulo: "Atendimento", valor: c.horario, href: "" } : null,
  ].filter((x): x is { rotulo: string; valor: string; href: string } => !!x);
  if (!itens.length)
    return <AvisoPrevia ctx={ctx}>Contato sem nenhuma forma preenchida: não aparece no site.</AvisoPrevia>;
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? id : undefined} rotulo="Contato">
      {c.titulo ? (
        <TituloSecao tom={tom} id={id}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.texto ? <p className={`mt-3 max-w-[60ch] whitespace-pre-line ${cor.apoio}`}>{c.texto}</p> : null}
      <dl className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
        {itens.map((i) => (
          <div key={i.rotulo} className="min-w-0">
            <dt className={`text-[14px] ${cor.apoio}`}>{i.rotulo}</dt>
            <dd className="mt-1 whitespace-pre-line text-[17px] font-semibold [overflow-wrap:anywhere]">
              {i.href ? (
                <LinkSite href={i.href} className={`underline underline-offset-4 ${cor.link}`}>
                  {i.valor}
                </LinkSite>
              ) : (
                i.valor
              )}
            </dd>
          </div>
        ))}
      </dl>
    </Moldura>
  );
}

// --- Divisor -------------------------------------------------------------------

const ALTURA_DIVISOR = { p: "py-2", m: "py-6", g: "py-12" } as const;

export function Divisor({ secao, tom }: P<"divisor">) {
  const c = secao.config;
  const cor = tom === "claro" ? "border-papel-borda" : "border-white/20";
  return (
    <Moldura aparencia={secao.aparencia} espaco={ALTURA_DIVISOR[c.tamanho]}>
      {c.estilo === "linha" ? (
        <hr className={`border-t ${cor}`} />
      ) : c.estilo === "bolinhas" ? (
        <div aria-hidden="true" className="flex justify-center gap-2.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={`size-2.5 rounded-full ${
                i === 2
                  ? tom === "claro"
                    ? "bg-esmeralda"
                    : "bg-dourado"
                  : `border-[1.5px] ${tom === "claro" ? "border-borda-forte" : "border-white/50"}`
              }`}
            />
          ))}
        </div>
      ) : (
        <div aria-hidden="true" />
      )}
    </Moldura>
  );
}
