import { REDES, type Secao } from "@app/validators";
import type { DepoimentoPublico, ProfessorPublico } from "@/lib/site";
import {
  AvisoPrevia,
  type Contexto,
  classeCartao,
  cores,
  ImagemSite,
  LinkSite,
  TituloSecao,
  type Tom,
  VideoIncorporado,
} from "../base";
import { Carrossel } from "../interativos";
import { Moldura } from "../moldura";

const NOME_REDE = Object.fromEntries(REDES) as Record<string, string>;

function ordenarPor<T extends { id: string }>(todos: T[], ids: string[]): T[] {
  const porId = new Map(todos.map((x) => [x.id, x]));
  return ids.map((id) => porId.get(id)).filter((x): x is T => !!x);
}

const iniciais = (nome: string) =>
  nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

// --- Professores -----------------------------------------------------------

export function Professores({ secao, ctx, tom }: { secao: Secao<"professores">; ctx: Contexto; tom: Tom }) {
  const c = secao.config;
  const lista = c.modo === "manual" ? ordenarPor(ctx.dados.professores, c.professores) : ctx.dados.professores;
  if (lista.length === 0) {
    return (
      <AvisoPrevia ctx={ctx}>
        “{c.titulo || "Professores"}” não aparece no site: nenhum professor está marcado como visível (Personalização ›
        Professores).
      </AvisoPrevia>
    );
  }
  const tituloId = `t-${secao.id}`;
  const cor = cores[tom];
  const cartao = (p: ProfessorPublico, compacto: boolean) => (
    <CartaoProfessor p={p} c={c} tom={tom} ctx={ctx} compacto={compacto} fundo={secao.aparencia.fundo} />
  );
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? tituloId : undefined} rotulo="Professores">
      {c.titulo ? (
        <TituloSecao tom={tom} id={tituloId}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.descricao ? <p className={`mt-3 max-w-[60ch] whitespace-pre-line ${cor.apoio}`}>{c.descricao}</p> : null}
      {c.layout === "carrossel" ? (
        <div className="mt-10">
          <Carrossel rotulo={c.titulo || "Professores"} tom={tom}>
            {lista.map((p) => (
              <li key={p.id} className="w-[min(84%,320px)] shrink-0 snap-start">
                {cartao(p, false)}
              </li>
            ))}
          </Carrossel>
        </div>
      ) : c.layout === "lista" ? (
        <ul className="mt-10">
          {lista.map((p) => (
            <li key={p.id} className={`border-t py-8 ${cor.borda}`}>
              <LinhaProfessor p={p} c={c} tom={tom} />
            </li>
          ))}
        </ul>
      ) : (
        <ul
          className={`mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 ${
            c.layout === "grade" ? "min-[420px]:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {lista.map((p) => (
            <li key={p.id} className="min-w-0">
              {cartao(p, c.layout === "grade")}
            </li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}

function Foto({ p, tamanho }: { p: ProfessorPublico; tamanho: string }) {
  return p.fotoUrl ? (
    // biome-ignore lint/performance/noImgElement: foto do perfil da equipe (rota própria, já pequena).
    <img
      src={p.fotoUrl}
      alt={`Foto de ${p.nome}`}
      width={160}
      height={160}
      loading="lazy"
      decoding="async"
      className={`${tamanho} shrink-0 rounded-full object-cover`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${tamanho} flex shrink-0 items-center justify-center rounded-full bg-esmeralda-claro font-editorial text-[22px] font-semibold text-esmeralda`}
    >
      {iniciais(p.nome)}
    </span>
  );
}

function Redes({ p, tom }: { p: ProfessorPublico; tom: Tom }) {
  if (!p.redes.length) return null;
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[14px] font-semibold">
      {p.redes.map((r) => (
        <li key={r.href}>
          <LinkSite
            href={r.href}
            className={`underline underline-offset-4 ${cores[tom].link}`}
            rotulo={`${NOME_REDE[r.rede] ?? r.rede} de ${p.nome}`}
          >
            {NOME_REDE[r.rede] ?? r.rede}
          </LinkSite>
        </li>
      ))}
    </ul>
  );
}

function Detalhes({ p, c, tom }: { p: ProfessorPublico; c: Secao<"professores">["config"]; tom: Tom }) {
  const cor = cores[tom];
  return (
    <>
      {p.formacao ? <p className={`mt-1 text-[15px] ${cor.apoio}`}>{p.formacao}</p> : null}
      {p.especialidades || p.disciplinas ? (
        <p className="mt-3 text-[14px]">{[p.especialidades, p.disciplinas].filter(Boolean).join(", ")}</p>
      ) : null}
      {p.experiencia ? <p className={`mt-1 text-[14px] ${cor.apoio}`}>{p.experiencia}</p> : null}
      {c.mostrarCursos && p.cursos.length ? (
        <p className="mt-3 text-[14px]">
          <span className={cor.apoio}>Cursos: </span>
          {p.cursos.map((x) => x.nome).join(", ")}
        </p>
      ) : null}
    </>
  );
}

function CartaoProfessor({
  p,
  c,
  tom,
  ctx,
  compacto,
  fundo,
}: {
  p: ProfessorPublico;
  c: Secao<"professores">["config"];
  tom: Tom;
  ctx: Contexto;
  compacto: boolean;
  fundo: Secao["aparencia"]["fundo"];
}) {
  const cor = cores[tom];
  return (
    <article aria-label={p.nome} className={`flex h-full flex-col p-6 ${classeCartao(ctx.tema, tom, fundo)}`}>
      <Foto p={p} tamanho={compacto ? "size-16" : "size-20"} />
      <h3 className={`mt-4 text-[19px] font-semibold leading-snug [overflow-wrap:anywhere] ${cor.titulo}`}>{p.nome}</h3>
      <Detalhes p={p} c={c} tom={tom} />
      {c.mostrarBio && p.bio ? (
        <details className="group mt-4">
          <summary className={`cursor-pointer text-[14px] font-semibold ${cor.link}`}>Biografia</summary>
          <p className={`mt-2 whitespace-pre-line text-[15px] leading-[1.6] ${cor.apoio}`}>{p.bio}</p>
        </details>
      ) : null}
      {p.videoUrl ? (
        <details className="mt-3">
          <summary className={`cursor-pointer text-[14px] font-semibold ${cor.link}`}>Vídeo de apresentação</summary>
          <VideoIncorporado url={p.videoUrl} titulo={p.nome} className="mt-3" />
        </details>
      ) : null}
      {c.mostrarRedes ? <Redes p={p} tom={tom} /> : null}
    </article>
  );
}

function LinhaProfessor({ p, c, tom }: { p: ProfessorPublico; c: Secao<"professores">["config"]; tom: Tom }) {
  const cor = cores[tom];
  return (
    <article aria-label={p.nome} className="flex flex-col gap-5 sm:flex-row">
      <Foto p={p} tamanho="size-24" />
      <div className="min-w-0">
        <h3 className={`font-editorial text-[24px] font-semibold leading-tight [overflow-wrap:anywhere] ${cor.titulo}`}>
          {p.nome}
        </h3>
        <Detalhes p={p} c={c} tom={tom} />
        {c.mostrarBio && p.bio ? (
          <p className={`mt-4 max-w-[68ch] whitespace-pre-line leading-[1.6] ${cor.apoio}`}>{p.bio}</p>
        ) : null}
        {p.videoUrl ? <VideoIncorporado url={p.videoUrl} titulo={p.nome} className="mt-5 max-w-xl" /> : null}
        {c.mostrarRedes ? <Redes p={p} tom={tom} /> : null}
      </div>
    </article>
  );
}

// --- Depoimentos -----------------------------------------------------------

export function Depoimentos({ secao, ctx, tom }: { secao: Secao<"depoimentos">; ctx: Contexto; tom: Tom }) {
  const c = secao.config;
  const todos = c.modo === "manual" ? ordenarPor(ctx.dados.depoimentos, c.depoimentos) : ctx.dados.depoimentos;
  const lista = todos.slice(0, c.modo === "manual" ? todos.length : (c.quantidade ?? 6));
  if (lista.length === 0) {
    return (
      <AvisoPrevia ctx={ctx}>
        “{c.titulo || "Depoimentos"}” não aparece no site: não há depoimentos publicados com autorização registrada.
      </AvisoPrevia>
    );
  }
  const tituloId = `t-${secao.id}`;
  const item = (d: DepoimentoPublico) => (
    <CartaoDepoimento d={d} tom={tom} ctx={ctx} fundo={secao.aparencia.fundo} lista={c.layout === "lista"} />
  );
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? tituloId : undefined} rotulo="Depoimentos">
      {c.titulo ? (
        <TituloSecao tom={tom} id={tituloId}>
          {c.titulo}
        </TituloSecao>
      ) : null}
      {c.layout === "carrossel" ? (
        <div className="mt-10">
          <Carrossel rotulo={c.titulo || "Depoimentos"} tom={tom}>
            {lista.map((d) => (
              <li key={d.id} className="w-[min(86%,380px)] shrink-0 snap-start">
                {item(d)}
              </li>
            ))}
          </Carrossel>
        </div>
      ) : (
        <ul
          className={`mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 ${c.layout === "lista" ? "" : "md:grid-cols-2 lg:grid-cols-3"}`}
        >
          {lista.map((d) => (
            <li key={d.id} className="min-w-0">
              {item(d)}
            </li>
          ))}
        </ul>
      )}
    </Moldura>
  );
}

function CartaoDepoimento({
  d,
  tom,
  ctx,
  fundo,
  lista,
}: {
  d: DepoimentoPublico;
  tom: Tom;
  ctx: Contexto;
  fundo: Secao["aparencia"]["fundo"];
  lista: boolean;
}) {
  const cor = cores[tom];
  const foto = d.fotoMidiaId ? ctx.dados.midias[d.fotoMidiaId] : undefined;
  return (
    <figure
      className={`flex h-full flex-col p-6 ${classeCartao(ctx.tema, tom, fundo)} ${lista ? "md:flex-row md:gap-8" : ""}`}
    >
      <blockquote className={`site-corpo-g min-w-0 flex-1 whitespace-pre-line font-editorial ${cor.texto}`}>
        “{d.texto}”
      </blockquote>
      <figcaption className={`mt-6 flex items-center gap-3 ${lista ? "md:mt-0 md:w-64 md:shrink-0" : ""}`}>
        {foto?.tipo === "IMAGEM" ? (
          <span className="relative size-12 shrink-0 overflow-hidden rounded-full">
            <ImagemSite midia={foto} preencher tamanhos="48px" decorativa />
          </span>
        ) : null}
        <span className="min-w-0">
          <span className={`block font-semibold [overflow-wrap:anywhere] ${cor.titulo}`}>{d.nome}</span>
          {d.resultado || d.concurso ? (
            <span className={`block text-[14px] ${cor.apoio}`}>
              {[d.resultado, d.concurso].filter(Boolean).join(", ")}
            </span>
          ) : null}
        </span>
      </figcaption>
      {d.videoUrl ? (
        <details className="mt-4">
          <summary className={`cursor-pointer text-[14px] font-semibold ${cor.link}`}>Ver o vídeo</summary>
          <VideoIncorporado url={d.videoUrl} titulo={`Depoimento de ${d.nome}`} className="mt-3" />
        </details>
      ) : null}
    </figure>
  );
}
