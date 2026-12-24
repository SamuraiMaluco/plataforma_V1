import { type DocumentoPagina, type Tema, type TipoSecao, variaveisDoTema } from "@app/validators";
import type { Route } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { NOME_APP } from "@/lib/marca";
import type { DadosSite, MidiaPublica } from "@/lib/site";
import { AvisoPrevia, BotaoSite, type Contexto, LinkSite, tomDoFundo } from "./base";
import { type PropsSecao, RENDERIZADORES } from "./registro";

// O renderizador compartilhado: a página pública e a prévia do editor passam
// pelo mesmo componente, com os mesmos dados resolvidos. A única diferença na
// prévia são os avisos do que ficaria escondido.

export function PaginaSite({
  documento,
  tema,
  dados,
  agora,
  previa = false,
}: {
  documento: DocumentoPagina;
  tema: Tema;
  dados: DadosSite;
  agora: Date;
  previa?: boolean;
}) {
  const ctx: Contexto = { tema, dados, agora, previa };
  const ativas = documento.secoes.filter((s) => s.ativa);
  // Um único h1: o título do primeiro banner principal; sem banner, um h1 escondido com o nome.
  const primeiroHero = ativas.find((s) => s.tipo === "hero")?.id;
  const nome = tema.nome || NOME_APP;
  const logo = tema.logoMidiaId ? dados.midias[tema.logoMidiaId] : undefined;
  return (
    <div
      style={variaveisDoTema(tema) as CSSProperties}
      className={`site min-h-screen bg-white text-tinta ${tema.animacoes ? "" : "site-sem-animacao"}`}
    >
      <a
        href="#conteudo"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-semibold text-tinta focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Pular para o conteúdo
      </a>
      <Cabecalho tema={tema} nome={nome} logo={logo} />
      <main id="conteudo">
        {primeiroHero ? null : <h1 className="sr-only">{nome}</h1>}
        {ativas.length === 0 ? <AvisoPrevia ctx={ctx}>A página não tem seções ativas.</AvisoPrevia> : null}
        {ativas.map((s) => {
          const Comp = RENDERIZADORES[s.tipo] as (p: PropsSecao<TipoSecao>) => React.ReactNode;
          const secao = (
            <Comp
              key={s.id}
              secao={s}
              ctx={ctx}
              tom={tomDoFundo(s.aparencia.fundo)}
              nivel={s.id === primeiroHero ? 1 : 2}
            />
          );
          // Na prévia, cada seção é marcada para o editor rolar até ela.
          return previa ? (
            <div key={s.id} data-secao={s.id} className="contents">
              {secao}
            </div>
          ) : (
            secao
          );
        })}
      </main>
      <Rodape tema={tema} nome={nome} logo={logo} />
    </div>
  );
}

/** Marca do site: o logotipo enviado ou as bolinhas do cartão-resposta com o nome. */
function MarcaSite({ nome, logo, escuro }: { nome: string; logo?: MidiaPublica; escuro: boolean }) {
  if (logo?.tipo === "IMAGEM") {
    const altura = 36;
    const largura = logo.largura && logo.altura ? Math.round((logo.largura / logo.altura) * altura) : undefined;
    return (
      // biome-ignore lint/performance/noImgElement: logotipo da biblioteca (já otimizado).
      <img
        src={logo.url}
        alt={nome}
        width={largura}
        height={altura}
        className="h-9 w-auto max-w-[min(220px,50vw)] object-contain object-left"
      />
    );
  }
  const cheia = escuro ? "bg-sobre-escuro" : "bg-tinta";
  const vazia = escuro ? "border-[1.5px] border-apoio-escuro/60" : "border-[1.5px] border-borda-forte";
  const destaque = escuro ? "bg-dourado" : "bg-esmeralda";
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="grid shrink-0 grid-cols-3 gap-[3px]">
        {[cheia, vazia, vazia, vazia, destaque, vazia].map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: desenho fixo.
          <span key={i} className={`size-2 rounded-full ${c}`} />
        ))}
      </span>
      <span className="truncate text-lg font-bold tracking-[-0.01em]">{nome}</span>
    </span>
  );
}

function Cabecalho({ tema, nome, logo }: { tema: Tema; nome: string; logo?: MidiaPublica }) {
  const h = tema.cabecalho;
  const escuro = h.estilo === "escuro";
  const cor = escuro ? "bg-floresta text-sobre-escuro" : "border-b border-papel-borda bg-white text-tinta";
  const hover = escuro ? "hover:text-white" : "hover:text-esmeralda";
  const temMenu = h.links.length > 0 || h.mostrarEntrar;
  return (
    <header className={`${cor} ${h.fixo ? "sticky top-0 z-40" : ""}`}>
      <div className="mx-auto flex max-w-[var(--site-largura)] items-center justify-between gap-3 px-5 py-5">
        <Link href="/" className="min-w-0 rounded-lg">
          <MarcaSite nome={nome} logo={logo} escuro={escuro} />
          <span className="sr-only">, página inicial</span>
        </Link>
        <nav aria-label="Principal" className="flex shrink-0 items-center gap-1 text-[15px] font-medium sm:gap-2">
          {h.links.map((l) => (
            <LinkSite
              key={`${l.href}-${l.texto}`}
              href={l.href}
              className={`hidden min-h-11 items-center rounded-full px-3 md:flex ${hover}`}
            >
              {l.texto}
            </LinkSite>
          ))}
          {h.mostrarEntrar ? (
            <Link href="/entrar" className={`hidden min-h-11 items-center rounded-full px-3 min-[400px]:flex ${hover}`}>
              Entrar
            </Link>
          ) : null}
          {h.botao.texto && h.botao.href ? (
            <BotaoSite texto={h.botao.texto} href={h.botao.href} tom={escuro ? "escuro" : "claro"} tamanho="p" />
          ) : null}
          {temMenu ? <MenuCelular tema={tema} escuro={escuro} /> : null}
        </nav>
      </div>
    </header>
  );
}

/** Menu do celular: abre com um toque, sem JavaScript (details/summary). */
function MenuCelular({ tema, escuro }: { tema: Tema; escuro: boolean }) {
  const h = tema.cabecalho;
  // Sem links extras, o "Entrar" já cabe na barra a partir de 400px.
  const escondeEm = h.links.length ? "md:hidden" : "min-[400px]:hidden";
  return (
    <details className={`relative ${escondeEm}`}>
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center rounded-full px-3 font-semibold [&::-webkit-details-marker]:hidden ${
          escuro ? "hover:text-white" : "hover:text-esmeralda"
        }`}
      >
        Menu
      </summary>
      <ul className="absolute top-full right-0 z-50 mt-2 w-[min(18rem,calc(100vw-2.5rem))] rounded-2xl border border-papel-borda bg-white p-2 text-tinta shadow-flutuante">
        {h.links.map((l) => (
          <li key={`${l.href}-${l.texto}`}>
            <LinkSite href={l.href} className="flex min-h-11 items-center rounded-xl px-3 hover:bg-papel">
              {l.texto}
            </LinkSite>
          </li>
        ))}
        {h.mostrarEntrar ? (
          <li>
            <Link href="/entrar" className="flex min-h-11 items-center rounded-xl px-3 hover:bg-papel">
              Entrar
            </Link>
          </li>
        ) : null}
      </ul>
    </details>
  );
}

const LEGAIS = [
  { texto: "Termos de uso", href: "/termos" },
  { texto: "Privacidade", href: "/privacidade" },
  { texto: "Cookies", href: "/cookies" },
];

function Rodape({ tema, nome, logo }: { tema: Tema; nome: string; logo?: MidiaPublica }) {
  const r = tema.rodape;
  return (
    <footer className="bg-floresta-2 text-apoio-escuro">
      <div className="mx-auto flex max-w-[var(--site-largura)] flex-wrap items-start justify-between gap-8 px-5 py-10 text-[14px]">
        <div className="min-w-0 text-sobre-escuro">
          <MarcaSite nome={nome} logo={logo} escuro />
          {r.descricao ? <p className="mt-3 max-w-[36ch] text-apoio-escuro">{r.descricao}</p> : null}
        </div>
        <nav aria-label="Rodapé" className="flex flex-wrap gap-x-12 gap-y-2.5">
          {r.links.length ? (
            <ul className="grid content-start gap-y-2.5">
              {r.links.map((l) => (
                <li key={`${l.href}-${l.texto}`}>
                  <LinkSite href={l.href} className="hover:text-white">
                    {l.texto}
                  </LinkSite>
                </li>
              ))}
            </ul>
          ) : null}
          {r.mostrarLegais ? (
            <ul className="grid content-start gap-y-2.5">
              {LEGAIS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href as Route} className="hover:text-white">
                    {l.texto}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </nav>
      </div>
    </footer>
  );
}
