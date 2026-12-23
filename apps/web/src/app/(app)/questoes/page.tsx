import { type Prisma, prisma } from "@app/db";
import { SITUACOES } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerCurso, podeVerDisciplina, questoesLiberadas, semCurso } from "@/lib/acesso";
import { achatar, caminhos, montarArvore } from "@/lib/arvore";
import { assuntosDaDisciplina as buscarAssuntos, opcoesDosFiltros } from "@/lib/catalogo";
import { inicioDoDiaEmSaoPaulo } from "@/lib/datas";
import { rotuloOrigem } from "@/lib/rotulos";
import { exigirUsuario } from "@/lib/sessao";
import { CartaoQuestao } from "./cartao-questao";
import { Filtros } from "./filtros";

// Depende de quem está logado e do que já respondeu: a página espera pelos dados.
export const instant = false;

export const metadata: Metadata = { title: "Questões" };

const filtrosSchema = z.object({
  concurso: z.uuid().optional().catch(undefined),
  disciplina: z.uuid().optional().catch(undefined),
  assunto: z.uuid().optional().catch(undefined),
  situacao: z.enum(SITUACOES).catch("todas"),
  // Número da questão atual: navegar por número (e não por página) não pula
  // questão quando "que não resolvi" tira da lista a que acabou de ser respondida.
  q: z.coerce.number().int().min(1).optional().catch(undefined),
});

export default async function PaginaQuestoes({ searchParams }: PageProps<"/questoes">) {
  const usuario = await exigirUsuario();
  const brutos = await searchParams;
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
  const f = filtrosSchema.parse({
    concurso: um(brutos.concurso),
    disciplina: um(brutos.disciplina),
    assunto: um(brutos.assunto),
    situacao: um(brutos.situacao) ?? "todas",
    q: um(brutos.q),
  });

  // --- Opções dos filtros (só o que o aluno pode ver) -------------------------
  // Só os cursos que ele tem e as matérias deles; a trava de verdade é o
  // `questoesLiberadas` na consulta (e o responderQuestao confere de novo).
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  if (semCurso(acesso)) return <SemCurso />;
  const opcoes = await opcoesDosFiltros();
  const concursos = opcoes.concursos.filter((c) => podeVerCurso(acesso, c.id));
  const todasDisciplinas = opcoes.disciplinas.filter((d) => podeVerDisciplina(acesso, d.id));

  const concurso = concursos.find((c) => c.id === f.concurso);
  const doEdital = concurso ? new Set(concurso.disciplinas.map((d) => d.disciplinaId)) : null;
  const disciplinas = doEdital ? todasDisciplinas.filter((d) => doEdital.has(d.id)) : todasDisciplinas;
  // Filtro que não combina com o resto (disciplina fora do edital, assunto de
  // outra disciplina) é ignorado em vez de virar uma lista vazia sem explicação.
  // A lista dos filtros vem do cache; a validade do filtro não depende dela.
  const disciplinaId =
    f.disciplina && (!doEdital || doEdital.has(f.disciplina)) && podeVerDisciplina(acesso, f.disciplina)
      ? f.disciplina
      : undefined;
  const assuntosDaDisciplina = disciplinaId ? await buscarAssuntos(disciplinaId) : [];
  const assuntoId = assuntosDaDisciplina.some((a) => a.id === f.assunto) ? f.assunto : undefined;

  // Assunto escolhido vale com os subassuntos: "Sintaxe" inclui "Crase".
  const assuntosDoFiltro = assuntoId ? descendentes(assuntosDaDisciplina, assuntoId) : null;

  const ondeBase: Prisma.QuestaoWhereInput = {
    status: "PUBLICADA",
    ...questoesLiberadas(acesso),
    ...(disciplinaId ? { disciplinaId } : doEdital ? { disciplinaId: { in: [...doEdital] } } : {}),
    ...(assuntosDoFiltro ? { assuntos: { some: { assuntoId: { in: assuntosDoFiltro } } } } : {}),
  };
  const onde: Prisma.QuestaoWhereInput = {
    ...ondeBase,
    ...(f.situacao === "nao-resolvidas" ? { respostas: { none: { usuarioId: usuario.id } } } : {}),
    ...(f.situacao === "erradas" ? { respostas: { some: { usuarioId: usuario.id, correta: false } } } : {}),
  };

  const selecao = {
    id: true,
    numero: true,
    tipo: true,
    enunciado: true,
    ondeCaiu: true,
    disciplina: { select: { nome: true } },
    assuntos: { select: { assunto: { select: { id: true, nome: true, paiId: true, disciplinaId: true } } } },
    // Regra 2: nada de `correta` nem `comentario` aqui. Eles só saem pela ação de responder.
    alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true } },
  } satisfies Prisma.QuestaoSelect;

  const [total, atual, hoje, nosFiltros] = await Promise.all([
    prisma.questao.count({ where: onde }),
    prisma.questao.findFirst({
      where: { ...onde, ...(f.q ? { numero: { gte: f.q } } : {}) },
      orderBy: { numero: "asc" },
      select: selecao,
    }),
    prisma.resposta.groupBy({
      by: ["correta"],
      where: { usuarioId: usuario.id, criadaEm: { gte: inicioDoDiaEmSaoPaulo() } },
      _count: { _all: true },
    }),
    prisma.resposta.groupBy({
      by: ["correta"],
      where: { usuarioId: usuario.id, questao: ondeBase },
      _count: { _all: true },
    }),
  ]);

  const [anterior, proxima, antes, minhas] = atual
    ? await Promise.all([
        prisma.questao.findFirst({
          where: { ...onde, numero: { lt: atual.numero } },
          orderBy: { numero: "desc" },
          select: { numero: true },
        }),
        prisma.questao.findFirst({
          where: { ...onde, numero: { gt: atual.numero } },
          orderBy: { numero: "asc" },
          select: { numero: true },
        }),
        prisma.questao.count({ where: { ...onde, numero: { lt: atual.numero } } }),
        prisma.resposta.findMany({
          where: { usuarioId: usuario.id, questaoId: atual.id },
          orderBy: { criadaEm: "desc" },
          select: { correta: true },
        }),
      ])
    : [null, null, 0, []];

  const link = (numero: number) => {
    const p = new URLSearchParams();
    if (concurso) p.set("concurso", concurso.id);
    if (disciplinaId) p.set("disciplina", disciplinaId);
    if (assuntoId) p.set("assunto", assuntoId);
    if (f.situacao !== "todas") p.set("situacao", f.situacao);
    p.set("q", String(numero));
    return `/questoes?${p.toString()}` as const;
  };

  const somar = (g: { correta: boolean; _count: { _all: number } }[]) => ({
    respondidas: g.reduce((t, x) => t + x._count._all, 0),
    acertos: g.find((x) => x.correta)?._count._all ?? 0,
  });
  const statsHoje = somar(hoje);
  const statsFiltro = somar(nosFiltros);
  const temFiltro = Boolean(concurso || disciplinaId || assuntoId || f.situacao !== "todas");

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link
          href={concurso ? `/cursos/${concurso.id}` : "/cursos"}
          className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-tinta hover:text-foco"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <path d="M15 5l-7 7 7 7" />
          </svg>
          {concurso ? concurso.nome : "Cursos"}
        </Link>
        <h1 className="mt-2 text-[clamp(34px,5vw,48px)] font-bold leading-[1.02] tracking-[-0.035em]">Questões</h1>
        <p className="mt-2 text-base text-secundario">
          {total.toLocaleString("pt-BR")} {total === 1 ? "questão" : "questões"}
          {temFiltro ? " com estes filtros" : " para resolver"}.
        </p>
      </header>

      <Filtros
        valores={{
          concurso: concurso?.id,
          disciplina: disciplinaId,
          assunto: assuntoId,
          situacao: f.situacao,
        }}
        concursos={concursos.map((c) => ({ id: c.id, nome: c.nome }))}
        disciplinas={disciplinas}
        assuntos={achatar(montarArvore(assuntosDaDisciplina)).map((a) => ({ id: a.id, nome: a.nome, nivel: a.nivel }))}
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_250px]">
        <div className="flex flex-col gap-4">
          {atual ? (
            <>
              <CartaoQuestao
                key={atual.id}
                questao={{
                  id: atual.id,
                  numero: atual.numero,
                  tipo: atual.tipo,
                  enunciado: atual.enunciado,
                  origem: rotuloOrigem(atual),
                  caminho: caminhoDaQuestao(atual),
                  alternativas: atual.alternativas,
                }}
                historico={historico(minhas)}
                proxima={proxima ? link(proxima.numero) : undefined}
              />
              <nav aria-label="Navegar entre questões" className="flex items-center justify-between gap-3 text-[15px]">
                {anterior ? (
                  <Link
                    href={link(anterior.numero)}
                    className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-foco hover:bg-foco-claro"
                  >
                    Anterior
                  </Link>
                ) : (
                  <span />
                )}
                <span className="font-semibold">
                  {antes + 1} de {total.toLocaleString("pt-BR")}
                </span>
                {proxima ? (
                  <Link
                    href={link(proxima.numero)}
                    className="inline-flex min-h-11 items-center rounded-full px-3 font-semibold text-foco hover:bg-foco-claro"
                  >
                    Próxima
                  </Link>
                ) : (
                  <span />
                )}
              </nav>
            </>
          ) : (
            <Cartao className="px-6 py-10 text-center">
              <h2 className="text-[17px] font-semibold">
                {f.situacao === "nao-resolvidas" && total === 0 && statsFiltro.respondidas > 0
                  ? "Você resolveu todas as questões destes filtros"
                  : f.situacao === "erradas"
                    ? "Nenhuma questão errada aqui"
                    : temFiltro
                      ? "Nenhuma questão com estes filtros"
                      : "Ainda não há questões publicadas"}
              </h2>
              <p className="mx-auto mt-2 max-w-md text-secundario">
                {temFiltro
                  ? "Troque ou limpe os filtros para ver mais questões."
                  : "Volte em breve: a equipe está cadastrando."}
              </p>
            </Cartao>
          )}
        </div>

        <aside aria-label="Seu desempenho" className="flex flex-col gap-4">
          <Numeros titulo="Hoje" {...statsHoje} />
          <Numeros titulo={temFiltro ? "Nestes filtros" : "No total"} {...statsFiltro} />
          {statsFiltro.respondidas - statsFiltro.acertos > 0 && f.situacao !== "erradas" ? (
            <Link
              href={`/questoes?${new URLSearchParams({
                ...(concurso ? { concurso: concurso.id } : {}),
                ...(disciplinaId ? { disciplina: disciplinaId } : {}),
                ...(assuntoId ? { assunto: assuntoId } : {}),
                situacao: "erradas",
              }).toString()}`}
              className="link-caneta text-sm"
            >
              Rever as que errei
            </Link>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Numeros({ titulo, respondidas, acertos }: { titulo: string; respondidas: number; acertos: number }) {
  return (
    <Cartao className="px-5 py-4">
      <h2 className="text-[15px] font-semibold">{titulo}</h2>
      {respondidas === 0 ? (
        <p className="mt-1.5 text-sm text-secundario">Nenhuma resposta ainda.</p>
      ) : (
        <dl className="mt-2 grid grid-cols-2 gap-2">
          <div>
            <dt className="text-[13px] text-secundario">Respondidas</dt>
            <dd className="titulo text-[28px] font-bold tabular-nums">{respondidas}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-secundario">Acertos</dt>
            <dd className="titulo text-[28px] font-bold tabular-nums">{Math.round((acertos / respondidas) * 100)}%</dd>
          </div>
        </dl>
      )}
    </Cartao>
  );
}

function historico(respostas: { correta: boolean }[]): string | undefined {
  const [ultima] = respostas;
  if (!ultima) return undefined;
  const vezes = respostas.length === 1 ? "1 vez" : `${respostas.length} vezes`;
  return `Você já respondeu ${vezes}. Na última, ${ultima.correta ? "acertou" : "errou"}.`;
}

type AssuntoDaQuestao = { assunto: { id: string; nome: string; paiId: string | null; disciplinaId: string } };

/** "Língua Portuguesa › Concordância verbal". Mostra o assunto mais específico. */
function caminhoDaQuestao(q: { disciplina: { nome: string }; assuntos: AssuntoDaQuestao[] }): string {
  const [primeiro] = q.assuntos;
  if (!primeiro) return q.disciplina.nome;
  const nomes = caminhos(q.assuntos.map((a) => a.assunto));
  return `${q.disciplina.nome} › ${nomes.get(primeiro.assunto.id) ?? primeiro.assunto.nome}`;
}

function descendentes(itens: { id: string; paiId: string | null }[], raiz: string): string[] {
  const filhos = new Map<string, string[]>();
  for (const a of itens) if (a.paiId) filhos.set(a.paiId, [...(filhos.get(a.paiId) ?? []), a.id]);
  const resultado: string[] = [];
  const pilha = [raiz];
  while (pilha.length > 0) {
    const atual = pilha.pop() as string;
    resultado.push(atual);
    pilha.push(...(filhos.get(atual) ?? []));
  }
  return resultado;
}

function SemCurso() {
  return (
    <div className="flex flex-col gap-6">
      <Cartao className="px-6 py-10 text-center">
        <h1 className="text-[20px] font-semibold">As questões vêm com o seu curso</h1>
        <p className="mx-auto mt-2 max-w-md text-secundario">
          Escolha um curso para resolver as questões comentadas das matérias dele.
        </p>
        <Link href="/cursos/catalogo" className="link-caneta mt-4 inline-block">
          Ver cursos
        </Link>
      </Cartao>
    </div>
  );
}
