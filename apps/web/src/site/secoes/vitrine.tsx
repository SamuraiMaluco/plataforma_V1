import { formatarPreco, rotuloAcesso, type Secao } from "@app/validators";
import Link from "next/link";
import { Autoria } from "@/components/autoria";
import type { CursoDoSite } from "@/lib/site";
import { AvisoPrevia, BotaoSite, type Contexto, classeCartao, cores, plural, TituloSecao, type Tom } from "../base";
import { Carrossel } from "../interativos";
import { Moldura } from "../moldura";

// Vitrine: os cursos vêm do catálogo real (mesma consulta da página de cursos).
// Preço, acesso e conteúdo são os do curso; o painel só escolhe quais e como.

type Config = Secao<"vitrine">["config"];

export function escolherCursos(c: Config, cursos: CursoDoSite[]): CursoDoSite[] {
  const qtd = c.quantidade ?? 3;
  switch (c.modo) {
    case "manual": {
      const porId = new Map(cursos.map((x) => [x.id, x]));
      return c.cursos.map((id) => porId.get(id)).filter((x): x is CursoDoSite => !!x);
    }
    case "recentes":
      return [...cursos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, qtd);
    case "gratuitos":
      return cursos.filter((x) => x.precoCentavos === 0).slice(0, qtd);
    case "maisVendidos":
      // Só cursos com venda paga de verdade; empate pelo nome.
      return cursos
        .filter((x) => x.vendas > 0)
        .sort((a, b) => b.vendas - a.vendas || a.nome.localeCompare(b.nome, "pt-BR"))
        .slice(0, qtd);
    case "materia": {
      const alvo = c.materia[0];
      return cursos.filter((x) => alvo && x.disciplinaIds.includes(alvo)).slice(0, qtd);
    }
    default:
      return cursos.slice(0, qtd);
  }
}

export function Vitrine({ secao, ctx, tom }: { secao: Secao<"vitrine">; ctx: Contexto; tom: Tom }) {
  const c = secao.config;
  const cursos = escolherCursos(c, ctx.dados.cursos);
  const automatico = c.modo === "catalogo" || c.modo === "recentes";
  if (cursos.length === 0 && !automatico) {
    return (
      <AvisoPrevia ctx={ctx}>
        “{c.titulo || "Vitrine de cursos"}” não aparece no site: nenhum curso à venda atende a esta escolha
        {c.modo === "maisVendidos" ? " (ainda não há pedidos pagos)" : ""}.
      </AvisoPrevia>
    );
  }
  const tituloId = `t-${secao.id}`;
  const cor = cores[tom];
  return (
    <Moldura aparencia={secao.aparencia} rotuloId={c.titulo ? tituloId : undefined} rotulo="Cursos">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {c.titulo ? (
            <TituloSecao tom={tom} id={tituloId}>
              {c.titulo}
            </TituloSecao>
          ) : null}
          {c.descricao ? <p className={`mt-3 max-w-[60ch] whitespace-pre-line ${cor.apoio}`}>{c.descricao}</p> : null}
        </div>
        {c.linkCatalogo ? (
          <Link
            href="/catalogo"
            className={`font-semibold underline decoration-current/30 decoration-[1.5px] underline-offset-[5px] hover:decoration-current ${cor.link}`}
          >
            Ver o catálogo completo
          </Link>
        ) : null}
      </div>
      {cursos.length === 0 ? (
        <div className={`mt-8 border-t pt-8 ${cor.borda}`}>
          <p className={`font-editorial text-[22px] ${cor.titulo}`}>Os primeiros cursos abrem em breve.</p>
          <p className={`mt-2 max-w-[52ch] ${cor.apoio}`}>
            Crie sua conta agora: quando um curso abrir, ele aparece no catálogo para você escolher.
          </p>
          <BotaoSite texto="Criar conta" href="/cadastro" tom={tom} tamanho="m" className="mt-6" />
        </div>
      ) : c.layout === "lista" ? (
        <ul className="mt-8">
          {cursos.map((curso) => (
            <LinhaCurso key={curso.id} curso={curso} c={c} tom={tom} />
          ))}
        </ul>
      ) : c.layout === "grade" ? (
        <ul className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {cursos.map((curso) => (
            <li key={curso.id} className="min-w-0">
              <CartaoCurso curso={curso} c={c} tom={tom} ctx={ctx} fundo={secao.aparencia.fundo} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-8">
          <Carrossel rotulo={c.titulo || "Cursos"} tom={tom}>
            {cursos.map((curso) => (
              <li key={curso.id} className="w-[min(84%,340px)] shrink-0 snap-start">
                <CartaoCurso curso={curso} c={c} tom={tom} ctx={ctx} fundo={secao.aparencia.fundo} />
              </li>
            ))}
          </Carrossel>
        </div>
      )}
    </Moldura>
  );
}

function itensDoCurso(curso: CursoDoSite) {
  return [
    curso.aulas ? plural(curso.aulas, "videoaula", "videoaulas") : null,
    curso.questoes ? plural(curso.questoes, "questão comentada", "questões comentadas") : null,
    curso.simulados ? plural(curso.simulados, "simulado", "simulados") : null,
    curso.materiais ? plural(curso.materiais, "material em PDF", "materiais em PDF") : null,
  ].filter(Boolean);
}

const textoBotao = (curso: CursoDoSite) => (curso.precoCentavos === 0 ? "Começar grátis" : "Quero este curso");
// O mesmo destino da página inicial original: cadastro (ou entrada) já com o curso escolhido.
const destino = (curso: CursoDoSite) => `/cadastro?curso=${curso.id}`;

/** Um curso como linha editorial (sem cartão): o que vem nele, o preço e o acesso. */
function LinhaCurso({ curso, c, tom }: { curso: CursoDoSite; c: Config; tom: Tom }) {
  const cor = cores[tom];
  const itens = itensDoCurso(curso);
  const comercial = c.mostrarPreco || c.mostrarAcesso;
  return (
    <li
      className={`grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 border-t py-8 md:grid-cols-[minmax(0,1fr)_auto] ${cor.borda}`}
    >
      <article aria-label={curso.nome} className="min-w-0">
        <h3
          className={`font-editorial text-[26px] font-semibold leading-[1.2] tracking-[-0.01em] [overflow-wrap:anywhere] ${cor.titulo}`}
        >
          {curso.nome}
        </h3>
        {c.mostrarAutor ? <Autoria autor={curso.autor} className="mt-2" /> : null}
        {curso.descricao ? (
          <p className={`mt-3 line-clamp-3 max-w-[64ch] whitespace-pre-line ${cor.apoio}`}>{curso.descricao}</p>
        ) : null}
        {c.mostrarConteudo && itens.length > 0 ? <p className="mt-3 text-[15px]">{itens.join(", ")}</p> : null}
        {c.mostrarConteudo && curso.materias.length > 0 ? (
          <p className={`mt-1 text-[14px] ${cor.apoio}`}>Matérias: {curso.materias.join(", ")}</p>
        ) : null}
      </article>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 md:flex-col md:items-end md:justify-center md:text-right">
        {comercial ? (
          <div>
            {c.mostrarPreco ? (
              <p className={`font-editorial text-[28px] font-semibold leading-none ${cor.titulo}`}>
                {formatarPreco(curso.precoCentavos)}
              </p>
            ) : null}
            {c.mostrarAcesso ? (
              <p className={`mt-1.5 text-[14px] ${cor.apoio}`}>{rotuloAcesso(curso.acessoMeses)}</p>
            ) : null}
          </div>
        ) : null}
        <BotaoSite texto={textoBotao(curso)} href={destino(curso)} tom={tom} tamanho="m" />
      </div>
    </li>
  );
}

function CartaoCurso({
  curso,
  c,
  tom,
  ctx,
  fundo,
}: {
  curso: CursoDoSite;
  c: Config;
  tom: Tom;
  ctx: Contexto;
  fundo: Secao["aparencia"]["fundo"];
}) {
  const cor = cores[tom];
  const itens = itensDoCurso(curso);
  return (
    <article aria-label={curso.nome} className={`flex h-full flex-col p-6 ${classeCartao(ctx.tema, tom, fundo)}`}>
      <h3 className={`font-editorial text-[22px] font-semibold leading-[1.2] [overflow-wrap:anywhere] ${cor.titulo}`}>
        {curso.nome}
      </h3>
      {c.mostrarAutor ? <Autoria autor={curso.autor} className="mt-2" /> : null}
      {curso.descricao ? <p className={`mt-3 line-clamp-3 text-[15px] ${cor.apoio}`}>{curso.descricao}</p> : null}
      {c.mostrarConteudo && itens.length > 0 ? <p className="mt-3 text-[14px]">{itens.join(", ")}</p> : null}
      <div className="mt-auto pt-6">
        {c.mostrarPreco ? (
          <p className={`font-editorial text-[26px] font-semibold leading-none ${cor.titulo}`}>
            {formatarPreco(curso.precoCentavos)}
          </p>
        ) : null}
        {c.mostrarAcesso ? (
          <p className={`mt-1.5 text-[14px] ${cor.apoio}`}>{rotuloAcesso(curso.acessoMeses)}</p>
        ) : null}
        <BotaoSite texto={textoBotao(curso)} href={destino(curso)} tom={tom} tamanho="m" className="mt-4 w-full" />
      </div>
    </article>
  );
}
