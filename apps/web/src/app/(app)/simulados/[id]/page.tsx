import { prisma } from "@app/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Autoria } from "@/components/autoria";
import { SetaVoltar } from "@/components/seta-voltar";
import { Botao, Cartao } from "@/components/ui";
import { acessoDoAluno, podeVerCurso } from "@/lib/acesso";
import { autorDe, SELECT_AUTOR } from "@/lib/autoria";
import { exigirUsuario } from "@/lib/sessao";
import { iniciarTentativa } from "../acoes";

export const instant = false;

async function buscar(id: string, usuarioId: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.simulado.findFirst({
    // Rascunho é invisível para o aluno: 404, como se não existisse.
    where: { id, status: "PUBLICADO", concurso: { status: "PUBLICADO" }, questoes: { some: {} } },
    select: {
      id: true,
      titulo: true,
      descricao: true,
      autor: SELECT_AUTOR,
      tempoMinutos: true,
      concursoId: true,
      concurso: { select: { nome: true } },
      questoes: { select: { questao: { select: { disciplina: { select: { id: true, nome: true } } } } } },
      tentativas: {
        where: { usuarioId },
        orderBy: { iniciadaEm: "desc" },
        // Lista limitada: refazer o simulado sem fim não faz a página crescer sem fim.
        take: 30,
        select: { id: true, iniciadaEm: true, finalizadaEm: true, acertos: true, total: true },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/simulados/[id]">) {
  const usuario = await exigirUsuario();
  const s = await buscar((await params).id, usuario.id);
  return { title: s?.titulo ?? "Simulado" };
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function PaginaSimulado({ params }: PageProps<"/simulados/[id]">) {
  const usuario = await exigirUsuario();
  const s = await buscar((await params).id, usuario.id);
  // Simulado de curso que o aluno não tem: não existe para ele.
  if (!s || !podeVerCurso(await acessoDoAluno(usuario.id, usuario.papel), s.concursoId)) notFound();

  const porDisciplina = new Map<string, { nome: string; n: number }>();
  for (const { questao } of s.questoes) {
    const d = porDisciplina.get(questao.disciplina.id) ?? { nome: questao.disciplina.nome, n: 0 };
    d.n++;
    porDisciplina.set(questao.disciplina.id, d);
  }
  const emAndamento = s.tentativas.find((t) => !t.finalizadaEm);
  const feitas = s.tentativas.filter((t) => t.finalizadaEm);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={`/cursos/${s.concursoId}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          {s.concurso.nome}
        </Link>
        <p className="mt-3 text-[15px] font-semibold text-apoio">{s.concurso.nome}</p>
        <h1 className="mt-1 text-[34px] font-semibold leading-tight tracking-[-0.025em]">{s.titulo}</h1>
        <Autoria autor={autorDe(s.autor)} className="mt-2" />
        {s.descricao ? <p className="mt-1 max-w-2xl whitespace-pre-line text-secundario">{s.descricao}</p> : null}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Cartao className="p-5 sm:p-6">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-[13px] text-secundario">Questões</dt>
              <dd className="text-2xl font-semibold tabular-nums">{s.questoes.length}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-secundario">Tempo</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {s.tempoMinutos ? `${s.tempoMinutos} min` : "Livre"}
              </dd>
            </div>
          </dl>
          <h2 className="mt-6 text-sm font-semibold">Disciplinas</h2>
          <ul className="mt-2 divide-y divide-borda rounded-lg border border-borda">
            {[...porDisciplina.values()].map((d) => (
              <li key={d.nome} className="flex justify-between px-4 py-2.5 text-sm">
                <span>{d.nome}</span>
                <span className="tabular-nums text-secundario">{d.n}</span>
              </li>
            ))}
          </ul>
          <ul className="mt-6 flex list-disc flex-col gap-1 pl-5 text-sm text-secundario">
            <li>Suas respostas são salvas a cada clique; dá para fechar e continuar depois.</li>
            {s.tempoMinutos ? (
              <li>
                O relógio começa ao clicar em Começar e não para se você sair. No fim do tempo, o simulado é finalizado.
              </li>
            ) : null}
            <li>Gabarito e comentários aparecem quando você finalizar.</li>
          </ul>
          <form action={iniciarTentativa.bind(null, s.id)} className="mt-6">
            <Botao type="submit">
              {emAndamento ? "Continuar simulado" : feitas.length > 0 ? "Fazer de novo" : "Começar"}
            </Botao>
          </form>
        </Cartao>

        <Cartao className="p-5">
          <h2 className="text-[15px] font-semibold text-apoio">Suas tentativas</h2>
          {s.tentativas.length === 0 ? (
            <p className="mt-2 text-sm text-secundario">Você ainda não fez este simulado.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-borda">
              {s.tentativas.map((t) => (
                <li key={t.id}>
                  <Link
                    href={`/simulados/tentativas/${t.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-foco"
                  >
                    <span className="text-secundario">{dataHora.format(t.iniciadaEm)}</span>
                    <span className="font-semibold tabular-nums">
                      {t.finalizadaEm && t.total
                        ? `${t.acertos ?? 0}/${t.total} · ${Math.round(((t.acertos ?? 0) / t.total) * 100)}%`
                        : "Em andamento"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </div>
    </div>
  );
}
