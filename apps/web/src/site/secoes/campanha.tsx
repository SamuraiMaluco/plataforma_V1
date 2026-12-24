import { bannerNoAr, dataDeBrasilia, type Secao } from "@app/validators";
import { AvisoPrevia, BotaoSite, type Contexto, cores, ImagemSite, type Tom } from "../base";
import { Carrossel, Contagem } from "../interativos";
import { Moldura } from "../moldura";

// Banners e campanhas: aparecem e somem sozinhos pelo horário de Brasília
// (conferido a cada visita). Só texto, imagem e link: preço e pagamento não mudam aqui.

type Banner = Secao<"campanha">["config"]["banners"][number];

const quando = (v: string) => {
  const d = dataDeBrasilia(v);
  return d
    ? d.toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";
};

export function Campanha({ secao, ctx, tom }: { secao: Secao<"campanha">; ctx: Contexto; tom: Tom }) {
  const c = secao.config;
  const noAr = c.banners.filter((b) => bannerNoAr(b, ctx.agora));
  const mostrar = c.layout === "unico" ? noAr.slice(0, 1) : noAr;
  if (mostrar.length === 0) {
    const agenda = c.banners
      .map((b) =>
        b.inicio
          ? `“${b.titulo}” começa em ${quando(b.inicio)}`
          : b.fim
            ? `“${b.titulo}” terminou em ${quando(b.fim)}`
            : "",
      )
      .filter(Boolean);
    return (
      <AvisoPrevia ctx={ctx}>
        Banner fora do período agora, por isso não aparece no site{agenda.length ? `: ${agenda.join("; ")}` : ""}.
      </AvisoPrevia>
    );
  }
  return (
    <Moldura aparencia={secao.aparencia} rotulo="Campanha">
      {mostrar.length === 1 ? (
        <CartaoBanner b={mostrar[0] as Banner} ctx={ctx} tom={tom} />
      ) : (
        <Carrossel rotulo="Campanhas" tom={tom}>
          {mostrar.map((b, n) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a ordem é a do cadastro.
            <li key={n} className="w-full shrink-0 snap-start">
              <CartaoBanner b={b} ctx={ctx} tom={tom} />
            </li>
          ))}
        </Carrossel>
      )}
    </Moldura>
  );
}

function CartaoBanner({ b, ctx, tom }: { b: Banner; ctx: Contexto; tom: Tom }) {
  const cor = cores[tom];
  const img = b.imagem ? ctx.dados.midias[b.imagem] : undefined;
  const fim = b.fim ? dataDeBrasilia(b.fim) : null;
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)] items-center gap-x-10 gap-y-6 ${img?.tipo === "IMAGEM" ? "md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]" : ""}`}
    >
      <div className="min-w-0">
        <h2 className={`site-h2 [overflow-wrap:anywhere] ${cor.titulo}`}>{b.titulo}</h2>
        {b.texto ? (
          <p className={`site-corpo-g mt-3 max-w-[52ch] whitespace-pre-line ${cor.apoio}`}>{b.texto}</p>
        ) : null}
        {b.contagem && fim ? (
          <div className="mt-6">
            <Contagem fim={fim.toISOString()} rotuloFim={quando(b.fim)} />
          </div>
        ) : null}
        <BotaoSite texto={b.botaoTexto} href={b.botaoHref} tom={tom} className="mt-7" />
      </div>
      {img?.tipo === "IMAGEM" ? (
        <ImagemSite
          midia={img}
          recorte="16:9"
          tamanhos="(min-width: 768px) 50vw, 100vw"
          className="rounded-[var(--site-raio)]"
        />
      ) : null}
    </div>
  );
}
