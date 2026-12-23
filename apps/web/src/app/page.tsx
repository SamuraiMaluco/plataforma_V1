import { formatarPreco, rotuloAcesso } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Autoria } from "@/components/autoria";
import { BotaoLink, Marca } from "@/components/ui";
import { DESCRICAO_APP } from "@/lib/marca";
import { type CursoNaVitrine, cursosAVenda } from "@/lib/vitrine";
import { QuestaoAmostra } from "./questao-amostra";

export const metadata: Metadata = { description: DESCRICAO_APP };

const LIMITE_NA_INICIAL = 3;

export default function Inicio() {
  return (
    <div className="min-h-screen bg-white font-interface text-floresta">
      <Topo />
      <Abertura />
      <section
        id="cursos"
        aria-labelledby="cursos-titulo"
        className="mx-auto max-w-6xl px-5 py-[clamp(56px,8vw,104px)]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2
            id="cursos-titulo"
            className="font-editorial text-[clamp(30px,3.6vw,40px)] font-semibold leading-[1.1] tracking-[-0.015em]"
          >
            Cursos abertos
          </h2>
          <Link
            href="/catalogo"
            className="font-semibold text-esmeralda underline decoration-esmeralda/30 decoration-[1.5px] underline-offset-[5px] hover:decoration-esmeralda"
          >
            Ver o catálogo completo
          </Link>
        </div>
        <Suspense fallback={<CarregandoCursos />}>
          <CursosAbertos />
        </Suspense>
      </section>
      <ComoEstudar />
      <Chamada />
      <Rodape />
    </div>
  );
}

function Topo() {
  return (
    <header className="bg-floresta text-sobre-escuro">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
        <Link href="/" className="rounded-lg">
          <Marca claro />
          <span className="sr-only">, página inicial</span>
        </Link>
        <nav aria-label="Principal" className="flex items-center gap-1 text-[15px] font-medium sm:gap-2">
          <Link href="/catalogo" className="hidden min-h-11 items-center rounded-full px-3 hover:text-white sm:flex">
            Cursos
          </Link>
          <Link
            href="#como-estudar"
            className="hidden min-h-11 items-center rounded-full px-3 hover:text-white md:flex"
          >
            Como funciona
          </Link>
          <Link href="/entrar" className="flex min-h-11 items-center rounded-full px-3 hover:text-white">
            Entrar
          </Link>
          <BotaoLink href="/cadastro" variante="destaque" className="min-h-10 px-5 text-[15px]">
            Criar conta
          </BotaoLink>
        </nav>
      </div>
    </header>
  );
}

function Abertura() {
  return (
    <section className="overflow-hidden bg-floresta text-sobre-escuro">
      <div className="mx-auto grid grid-cols-[minmax(0,1fr)] max-w-6xl items-center gap-x-14 gap-y-12 px-5 pt-[clamp(32px,6vw,72px)] pb-[clamp(56px,8vw,96px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        <div>
          <h1 className="max-w-[15ch] font-editorial text-[clamp(40px,5.6vw,60px)] font-semibold leading-[1.04] tracking-[-0.02em] text-white">
            Estude para o seu concurso com método.
          </h1>
          <p className="mt-6 max-w-[46ch] text-[clamp(17px,1.5vw,19px)] leading-[1.6] text-apoio-escuro">
            Videoaulas com anotações ao lado, questões com o comentário logo depois da resposta, simulados cronometrados
            e o seu desempenho por assunto, tudo dentro do curso que você escolher.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-3">
            <BotaoLink href="/catalogo" variante="destaque" className="min-h-12 px-7 text-base">
              Ver os cursos
            </BotaoLink>
            <BotaoLink href="/entrar" variante="contorno-escuro" className="min-h-12 px-6 text-base">
              Já tenho conta
            </BotaoLink>
          </div>
        </div>
        <QuestaoAmostra />
      </div>
    </section>
  );
}

async function CursosAbertos() {
  await connection(); // lista do banco só na execução (nunca no build)
  const cursos = await cursosAVenda();
  if (cursos.length === 0) {
    return (
      <div className="mt-8 border-t border-papel-borda pt-8">
        <p className="font-editorial text-[22px]">Os primeiros cursos abrem em breve.</p>
        <p className="mt-2 max-w-[52ch] text-apoio-estudo">
          Crie sua conta agora: quando um curso abrir, ele aparece no catálogo para você escolher.
        </p>
        <BotaoLink href="/cadastro" variante="primario" className="mt-6">
          Criar conta
        </BotaoLink>
      </div>
    );
  }
  return (
    <ul className="mt-8">
      {cursos.slice(0, LIMITE_NA_INICIAL).map((c) => (
        <LinhaCurso key={c.id} curso={c} />
      ))}
    </ul>
  );
}

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

/** Um curso como linha editorial (sem cartão): o que vem nele, o preço e o acesso. */
function LinhaCurso({ curso }: { curso: CursoNaVitrine }) {
  const itens = [
    curso.aulas ? plural(curso.aulas, "videoaula", "videoaulas") : null,
    curso.questoes ? plural(curso.questoes, "questão comentada", "questões comentadas") : null,
    curso.simulados ? plural(curso.simulados, "simulado", "simulados") : null,
    curso.materiais ? plural(curso.materiais, "material em PDF", "materiais em PDF") : null,
  ].filter(Boolean);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 border-t border-papel-borda py-8 md:grid-cols-[minmax(0,1fr)_auto]">
      <article aria-label={curso.nome}>
        <h3 className="font-editorial text-[26px] font-semibold leading-[1.2] tracking-[-0.01em]">{curso.nome}</h3>
        <Autoria autor={curso.autor} className="mt-2" />
        {curso.descricao ? (
          <p className="mt-3 line-clamp-3 max-w-[64ch] whitespace-pre-line text-apoio-estudo">{curso.descricao}</p>
        ) : null}
        {itens.length > 0 ? <p className="mt-3 text-[15px]">{itens.join(", ")}</p> : null}
        {curso.materias.length > 0 ? (
          <p className="mt-1 text-[14px] text-apoio-estudo">Matérias: {curso.materias.join(", ")}</p>
        ) : null}
      </article>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 md:flex-col md:items-end md:justify-center md:text-right">
        <div>
          <p className="font-editorial text-[28px] font-semibold leading-none">{formatarPreco(curso.precoCentavos)}</p>
          <p className="mt-1.5 text-[14px] text-apoio-estudo">{rotuloAcesso(curso.acessoMeses)}</p>
        </div>
        <BotaoLink href={`/cadastro?curso=${curso.id}`} variante="primario">
          {curso.precoCentavos === 0 ? "Começar grátis" : "Quero este curso"}
        </BotaoLink>
      </div>
    </li>
  );
}

function CarregandoCursos() {
  return (
    <ul aria-busy="true" aria-label="Carregando cursos" className="mt-8">
      {[0, 1].map((i) => (
        <li key={i} className="grid gap-3 border-t border-papel-borda py-8">
          <span className="h-7 w-64 max-w-full rounded bg-papel" />
          <span className="h-4 w-96 max-w-full rounded bg-papel" />
        </li>
      ))}
    </ul>
  );
}

/* ---------- como é estudar: só o que a plataforma já faz ---------- */

const RECURSOS = [
  {
    titulo: "A aula e a sua anotação, lado a lado",
    texto:
      "Assista e anote sem trocar de tela. Se a nota abrir em tela cheia, o vídeo continua numa janela flutuante. Cada anotação fica guardada na matéria e na aula em que nasceu.",
    vinheta: <VinhetaAula />,
  },
  {
    titulo: "O comentário logo depois da resposta",
    texto:
      "Filtre por curso, matéria e assunto, ou só pelas que você ainda não resolveu ou já errou. O gabarito só aparece depois que você responde.",
    vinheta: <VinhetaQuestao />,
  },
  {
    titulo: "Simulado com relógio, como no dia da prova",
    texto:
      "A resposta é salva a cada clique. No fim, o resultado vem por disciplina, com a correção comentada de cada questão.",
    vinheta: <VinhetaSimulado />,
  },
  {
    titulo: "O que revisar, por assunto",
    texto: "Seu acerto por matéria e por assunto, dias de estudo e sequência mostram onde vale a pena voltar.",
    vinheta: <VinhetaDesempenho />,
  },
];

function ComoEstudar() {
  return (
    <section id="como-estudar" aria-labelledby="como-titulo" className="bg-papel">
      <div className="mx-auto max-w-6xl px-5 py-[clamp(56px,8vw,104px)]">
        <h2
          id="como-titulo"
          className="max-w-[20ch] font-editorial text-[clamp(30px,3.6vw,40px)] font-semibold leading-[1.1] tracking-[-0.015em]"
        >
          Como é estudar por aqui
        </h2>
        <p className="mt-4 max-w-[56ch] text-[17px] leading-[1.6] text-apoio-estudo">
          Você compra só o curso de que precisa e encontra nele as aulas, os materiais em PDF, as questões e os
          simulados das matérias daquele concurso.
        </p>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-14 md:grid-cols-2">
          {RECURSOS.map((r) => (
            <article key={r.titulo}>
              <div
                aria-hidden="true"
                className="flex h-44 items-center justify-center overflow-hidden rounded-[18px] bg-white"
              >
                {r.vinheta}
              </div>
              <h3 className="mt-5 text-[19px] font-semibold leading-snug">{r.titulo}</h3>
              <p className="mt-2 max-w-[52ch] leading-[1.6] text-apoio-estudo">{r.texto}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// Vinhetas: esquemas da interface real (sem números de resultado nem dados inventados).
function VinhetaAula() {
  return (
    <div className="flex w-[78%] gap-3">
      <div className="flex aspect-video flex-[1.6] items-center justify-center rounded-lg bg-floresta">
        <span className="ml-1 size-0 border-y-[9px] border-l-[15px] border-y-transparent border-l-dourado" />
      </div>
      <div className="flex flex-1 flex-col gap-2 rounded-lg bg-papel p-3">
        <span className="h-2 w-3/4 rounded bg-floresta/70" />
        <span className="h-1.5 w-full rounded bg-floresta/20" />
        <span className="h-1.5 w-5/6 rounded bg-floresta/20" />
        <span className="h-1.5 w-2/3 rounded bg-dourado/70" />
        <span className="h-1.5 w-4/5 rounded bg-floresta/20" />
      </div>
    </div>
  );
}

function VinhetaQuestao() {
  return (
    <div className="flex flex-col gap-2.5">
      {["A", "B", "C", "D"].map((l) => (
        <div key={l} className="flex items-center gap-3">
          <span
            className={`flex size-7 items-center justify-center rounded-full border-2 text-[12px] font-semibold ${
              l === "B"
                ? "border-esmeralda bg-esmeralda text-white"
                : l === "C"
                  ? "border-correcao text-correcao"
                  : "border-apoio-estudo/40 text-apoio-estudo"
            }`}
          >
            {l === "B" ? "✓" : l}
          </span>
          <span className={`h-1.5 rounded ${l === "C" ? "w-36 bg-correcao/35" : "w-44 bg-floresta/20"}`} />
        </div>
      ))}
    </div>
  );
}

function VinhetaSimulado() {
  const casas = Array.from({ length: 20 }, (_, i) => i);
  return (
    <div className="flex items-center gap-7">
      <div className="grid grid-cols-5 gap-2">
        {casas.map((i) => (
          <span
            key={i}
            className={`size-5 rounded-full ${i < 13 ? "bg-floresta" : "border-[1.5px] border-dashed border-apoio-estudo/50"}`}
          />
        ))}
      </div>
      <div className="flex size-20 items-center justify-center rounded-full border-[5px] border-papel-borda border-t-esmeralda border-r-esmeralda">
        <span className="h-6 w-0.5 origin-bottom -translate-y-2 rotate-45 rounded bg-floresta" />
      </div>
    </div>
  );
}

function VinhetaDesempenho() {
  const linhas = [0.86, 0.62, 0.41, 0.74];
  return (
    <div className="flex w-[70%] flex-col gap-3">
      {linhas.map((f, i) => (
        <div key={f} className="flex items-center gap-3">
          <span className="h-1.5 w-16 rounded bg-floresta/25" />
          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-papel">
            <span
              className={`block h-full rounded-full ${i === 2 ? "bg-dourado" : "bg-esmeralda"}`}
              style={{ width: `${f * 100}%` }}
            />
          </span>
        </div>
      ))}
    </div>
  );
}

function Chamada() {
  return (
    <section className="bg-floresta text-sobre-escuro">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-8 px-5 py-[clamp(48px,7vw,88px)]">
        <div>
          <h2 className="max-w-[22ch] font-editorial text-[clamp(28px,3.4vw,38px)] font-semibold leading-[1.12] text-white">
            Comece pelo curso do seu concurso.
          </h2>
          <p className="mt-3 text-apoio-escuro">Criar a conta é grátis; você paga só pelos cursos que escolher.</p>
        </div>
        <BotaoLink href="/catalogo" variante="destaque" className="min-h-12 px-7 text-base">
          Ver os cursos
        </BotaoLink>
      </div>
    </section>
  );
}

function Rodape() {
  return (
    <footer className="bg-floresta-2 text-apoio-escuro">
      <div className="mx-auto flex max-w-6xl flex-wrap items-start justify-between gap-8 px-5 py-10 text-[14px]">
        <div className="text-sobre-escuro">
          <Marca claro />
          <p className="mt-3 max-w-[36ch] text-apoio-escuro">Plataforma de estudos para concursos públicos.</p>
        </div>
        <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-12 gap-y-2.5">
          <Link href="/catalogo" className="hover:text-white">
            Cursos
          </Link>
          <Link href="/termos" className="hover:text-white">
            Termos de uso
          </Link>
          <Link href="/entrar" className="hover:text-white">
            Entrar
          </Link>
          <Link href="/privacidade" className="hover:text-white">
            Privacidade
          </Link>
          <Link href="/cadastro" className="hover:text-white">
            Criar conta
          </Link>
          <Link href="/cookies" className="hover:text-white">
            Cookies
          </Link>
        </nav>
      </div>
    </footer>
  );
}
