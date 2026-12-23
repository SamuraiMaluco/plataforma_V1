import { prisma } from "@app/db";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bolinha } from "@/components/bolinha";
import { ListaAnotacoes } from "@/components/lista-anotacoes";
import { BotaoLink, Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerCurso, questoesLiberadas, semCurso } from "@/lib/acesso";
import { anotacoesDoAluno } from "@/lib/anotacoes";
import { assistidasDoAluno, cursosPublicados, progresso } from "@/lib/cursos";
import { inicioDoDiaEmSaoPaulo } from "@/lib/datas";
import { exigirUsuario } from "@/lib/sessao";
import { CartaoRespostaDeHoje, CursosComModulos, type LinhaCurso } from "./blocos";

export const metadata: Metadata = { title: "Início" };

export default function Painel() {
  return (
    <div className="flex flex-col gap-12">
      <Suspense fallback={<Cabecalho nome={null} />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

function Cabecalho({ nome, apoio }: { nome: string | null; apoio?: string }) {
  return (
    <header>
      <h1 className="text-[clamp(34px,5vw,48px)] font-bold leading-[1.02] tracking-[-0.035em]">
        {nome ? `Bom estudo, ${nome}` : "Bom estudo"}
      </h1>
      <p className="mt-2 text-base text-secundario">
        {apoio ?? "Seu progresso aparece aqui conforme você assiste às aulas e resolve questões."}
      </p>
    </header>
  );
}

async function Conteudo() {
  const usuario = await exigirUsuario();
  const primeiroNome = usuario.nome.trim().split(/\s+/)[0] ?? null;
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  if (semCurso(acesso)) return <SemCurso usuarioId={usuario.id} nome={primeiroNome} />;

  const cursos = (await cursosPublicados()).filter((c) => podeVerCurso(acesso, c.id));
  const [publicadas, total, deHoje, assistidas, notas] = await Promise.all([
    // Só as questões dos cursos que o aluno tem.
    prisma.questao.count({ where: { status: "PUBLICADA", ...questoesLiberadas(acesso) } }),
    prisma.resposta.groupBy({ by: ["correta"], where: { usuarioId: usuario.id }, _count: { _all: true } }),
    prisma.resposta.findMany({
      where: { usuarioId: usuario.id, criadaEm: { gte: inicioDoDiaEmSaoPaulo() } },
      orderBy: { criadaEm: "asc" },
      select: { id: true, correta: true },
    }),
    assistidasDoAluno(
      usuario.id,
      cursos.flatMap((c) => c.aulas.map((a) => a.id)),
    ),
    anotacoesDoAluno(usuario.id, {}, 4),
  ]);
  const respondidas = total.reduce((t, g) => t + g._count._all, 0);
  const acertos = total.find((g) => g.correta)?._count._all ?? 0;

  const linhas: LinhaCurso[] = cursos.map((c) => ({ curso: c, ...progresso(c, assistidas) }));
  // O curso em andamento (com aula vista e aula por ver) vem primeiro.
  const atual = linhas.find((l) => l.feitas > 0 && l.proxima) ?? linhas.find((l) => l.proxima) ?? null;

  return (
    <>
      <Cabecalho
        nome={primeiroNome}
        apoio={
          deHoje.length > 0
            ? `Hoje você já respondeu ${deHoje.length} ${deHoje.length === 1 ? "questão" : "questões"}.`
            : undefined
        }
      />

      <section
        aria-label="Continuar"
        className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]"
      >
        {atual?.proxima ? (
          <Continuar linha={atual} />
        ) : (
          <div className="relative overflow-hidden rounded-[28px_28px_28px_6px] bg-cartao px-[clamp(24px,4vw,44px)] py-9">
            <h2 className="max-w-[16ch] text-[clamp(30px,4vw,44px)] font-bold leading-[1.04] tracking-[-0.035em]">
              {publicadas === 0 ? "Ainda não há questões disponíveis" : "Resolva questões no seu ritmo"}
            </h2>
            <p className="mt-4 max-w-[46ch] text-[17px] text-apoio">
              {publicadas === 0
                ? "Assim que a equipe publicar as primeiras, você poderá filtrar por curso, disciplina e assunto."
                : publicadas === 1
                  ? "Há 1 questão com gabarito comentado nos seus cursos."
                  : `São ${publicadas.toLocaleString("pt-BR")} questões com gabarito comentado nos seus cursos.`}
            </p>
            {publicadas > 0 ? (
              <BotaoLink href="/questoes" className="mt-7 min-h-12">
                Resolver questões
              </BotaoLink>
            ) : null}
          </div>
        )}
        <CartaoRespostaDeHoje respostas={deHoje} temQuestoes={publicadas > 0} />
      </section>

      <CursosComModulos linhas={linhas} assistidas={assistidas} />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="notas-recentes">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="notas-recentes" className="text-[22px] font-semibold">
              Suas anotações
            </h2>
            {notas.length > 0 ? (
              <Link href="/anotacoes" className="link-caneta">
                Ver todas
              </Link>
            ) : null}
          </div>
          <Cartao className="mt-3.5 overflow-hidden">
            {notas.length === 0 ? (
              <p className="px-6 py-5 text-secundario">
                Anote enquanto assiste às aulas: cada anotação aparece aqui, no curso e na matéria, já no lugar certo.
              </p>
            ) : (
              <ListaAnotacoes notas={notas} />
            )}
          </Cartao>
        </section>

        <section aria-labelledby="seus-numeros">
          <h2 id="seus-numeros" className="text-[22px] font-semibold">
            Seus números
          </h2>
          {respondidas === 0 ? (
            <p className="mt-3.5 text-secundario">
              {publicadas === 0
                ? "Os números aparecem quando você começar a resolver questões."
                : "Responda a primeira questão e os números começam a aparecer aqui."}
            </p>
          ) : (
            <>
              <dl className="mt-3.5 grid grid-cols-2 gap-3">
                <div className="rounded-[18px] bg-cartao px-5 py-4">
                  <dt className="text-sm text-secundario">Respondidas</dt>
                  <dd className="titulo mt-1 text-[34px] font-bold tabular-nums leading-none">
                    {respondidas.toLocaleString("pt-BR")}
                  </dd>
                  <dd className="mt-1.5 text-[13px] text-secundario">{deHoje.length} hoje</dd>
                </div>
                <div className="rounded-[18px] bg-cartao px-5 py-4">
                  <dt className="text-sm text-secundario">Acertos</dt>
                  <dd className="titulo mt-1 text-[34px] font-bold tabular-nums leading-none">
                    {Math.round((acertos / respondidas) * 100)}%
                  </dd>
                  <dd className="mt-1.5 text-[13px] text-secundario">
                    {acertos} de {respondidas}
                  </dd>
                </div>
              </dl>
              <ul className="mt-2 flex flex-col">
                <li>
                  <Link
                    href="/questoes"
                    className="flex min-h-12 items-center border-b border-borda-forte/70 font-semibold text-foco hover:text-foco-escuro"
                  >
                    Continuar resolvendo
                  </Link>
                </li>
                <li>
                  <Link
                    href="/questoes?situacao=erradas"
                    className="flex min-h-12 items-center border-b border-borda-forte/70 font-medium text-apoio hover:text-tinta"
                  >
                    Rever as que errei
                  </Link>
                </li>
                <li>
                  <Link
                    href="/desempenho"
                    className="flex min-h-12 items-center font-medium text-apoio hover:text-tinta"
                  >
                    Ver desempenho por assunto
                  </Link>
                </li>
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}

/** A aula para continuar, com o anel do progresso do curso ao fundo. */
function Continuar({ linha }: { linha: LinhaCurso }) {
  const { curso, feitas, total, proxima } = linha;
  if (!proxima) return null;
  const fracao = total > 0 ? feitas / total : 0;
  const circunferencia = 2 * Math.PI * 120;
  const posicao = curso.aulas.findIndex((a) => a.id === proxima.id) + 1;
  return (
    <div className="relative overflow-hidden rounded-[28px_28px_28px_6px] bg-cartao px-[clamp(24px,4vw,44px)] pt-9 pb-8">
      <svg
        aria-hidden="true"
        width="300"
        height="300"
        viewBox="0 0 300 300"
        className="pointer-events-none absolute -top-20 -right-[70px] max-sm:-top-28 max-sm:-right-32"
      >
        <circle cx="150" cy="150" r="120" fill="none" stroke="var(--color-trilho)" strokeWidth="44" />
        {fracao > 0 ? (
          <circle
            cx="150"
            cy="150"
            r="120"
            fill="none"
            stroke="var(--color-esmeralda)"
            strokeWidth="44"
            strokeLinecap="round"
            strokeDasharray={circunferencia}
            strokeDashoffset={circunferencia * (1 - fracao)}
            transform="rotate(-90 150 150)"
          />
        ) : null}
      </svg>
      <p className="relative text-[15px] text-secundario">
        {curso.nome}, {feitas} de {total} {total === 1 ? "aula assistida" : "aulas assistidas"}
      </p>
      <h2 className="relative mt-3.5 max-w-[14ch] text-[clamp(32px,4.4vw,52px)] font-bold leading-[1.03] tracking-[-0.035em] [overflow-wrap:anywhere]">
        {proxima.titulo}
      </h2>
      <p className="relative mt-4 max-w-[46ch] text-[17px] text-apoio">
        Aula {posicao} de {total}
        {proxima.modulo ? ` em ${proxima.modulo}` : ""}.
      </p>
      <div className="relative mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
        <BotaoLink href={`/cursos/${curso.id}/aulas/${proxima.id}` as Route} className="min-h-12">
          {feitas === 0 ? "Começar a assistir" : "Continuar assistindo"}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5v14l11-7z" />
          </svg>
        </BotaoLink>
        <Link href={`/cursos/${curso.id}`} className="link-caneta">
          Abrir o curso
        </Link>
      </div>
    </div>
  );
}

/** Aluno sem curso: primeiro passo é escolher (ou esperar a liberação do pedido). */
async function SemCurso({ usuarioId, nome }: { usuarioId: string; nome: string | null }) {
  const pendente = await prisma.pedido.findFirst({
    where: { usuarioId, status: "PENDENTE" },
    orderBy: { criadoEm: "desc" },
    select: { numero: true, concurso: { select: { nome: true } } },
  });
  return (
    <>
      <Cabecalho nome={nome} apoio="Tudo começa por um curso: aulas, materiais, simulados e questões comentadas." />
      <div className="relative overflow-hidden rounded-[28px_28px_28px_6px] bg-cartao px-[clamp(24px,4vw,44px)] py-9">
        <div aria-hidden="true" className="mb-6 flex gap-2.5">
          <Bolinha estado={pendente ? "parcial" : "vazia"} fracao={0.5} tamanho={34} />
          <Bolinha estado="vazia" tamanho={34} />
          <Bolinha estado="vazia" tamanho={34} />
        </div>
        {pendente ? (
          <>
            <h2 className="max-w-[20ch] text-[clamp(28px,3.6vw,40px)] font-bold leading-[1.05]">
              Pedido {pendente.numero} aguardando pagamento
            </h2>
            <p className="mt-3 max-w-[52ch] text-[17px] text-apoio">
              Assim que o pagamento de {pendente.concurso.nome} for confirmado, o curso aparece em Cursos com as aulas,
              os materiais e as questões.
            </p>
            <BotaoLink href="/cursos" variante="secundario" className="mt-7">
              Ver meus pedidos
            </BotaoLink>
          </>
        ) : (
          <>
            <h2 className="max-w-[20ch] text-[clamp(28px,3.6vw,40px)] font-bold leading-[1.05]">
              Escolha seu curso para começar
            </h2>
            <p className="mt-3 max-w-[52ch] text-[17px] text-apoio">
              Cada curso traz aulas, materiais, simulados e questões comentadas das matérias dele, tudo já filtrado para
              você.
            </p>
            <BotaoLink href="/cursos/catalogo" className="mt-7 min-h-12">
              Ver cursos
            </BotaoLink>
          </>
        )}
      </div>
    </>
  );
}
