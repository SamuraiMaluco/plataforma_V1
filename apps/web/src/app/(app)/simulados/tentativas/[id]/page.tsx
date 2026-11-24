import { prisma } from "@app/db";
import { type OrdemSimulado, ordemDaTentativa } from "@app/validators";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SetaVoltar } from "@/components/seta-voltar";
import { BotaoLink, Cartao } from "@/components/ui";
import { exigirUsuario } from "@/lib/sessao";
import { expirou, finalizar, tentativaDoAluno } from "../../tentativa";
import { Prova } from "./prova";

export const instant = false;

export const metadata = { title: "Simulado" };

export default async function PaginaTentativa({ params }: PageProps<"/simulados/tentativas/[id]">) {
  const usuario = await exigirUsuario();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  // De outro aluno: 404, nunca 403 (regra 4).
  const base = await tentativaDoAluno(id, usuario.id);
  if (!base) notFound();
  // Tempo esgotado com a tela fechada: finaliza agora, ao abrir.
  if (!base.finalizadaEm && expirou(base.prazo)) await finalizar(base.id);

  const t = await prisma.tentativa.findUniqueOrThrow({
    where: { id: base.id },
    select: {
      id: true,
      prazo: true,
      iniciadaEm: true,
      finalizadaEm: true,
      acertos: true,
      total: true,
      respostas: { select: { questaoId: true, letra: true, correta: true } },
      simulado: {
        select: { id: true, titulo: true, ordemAluno: true, concurso: { select: { id: true, nome: true } } },
      },
    },
  });

  return t.finalizadaEm ? <Resultado tentativa={t} /> : <EmAndamento tentativa={t} />;
}

type Tentativa = {
  id: string;
  prazo: Date | null;
  iniciadaEm: Date;
  finalizadaEm: Date | null;
  acertos: number | null;
  total: number | null;
  respostas: { questaoId: string; letra: string; correta: boolean | null }[];
  simulado: {
    id: string;
    titulo: string;
    ordemAluno: OrdemSimulado;
    concurso: { id: string; nome: string };
  };
};

async function EmAndamento({ tentativa: t }: { tentativa: Tentativa }) {
  const itens = await prisma.simuladoQuestao.findMany({
    where: { simuladoId: t.simulado.id },
    orderBy: { ordem: "asc" },
    select: {
      questao: {
        select: {
          id: true,
          tipo: true,
          enunciado: true,
          disciplina: { select: { id: true, nome: true } },
          // Regra 2: sem `correta` e sem `comentario` enquanto a prova está aberta.
          alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true } },
        },
      },
    },
  });
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px] font-semibold text-apoio">{t.simulado.concurso.nome}</p>
      <Prova
        tentativaId={t.id}
        titulo={t.simulado.titulo}
        prazo={t.prazo?.toISOString() ?? null}
        respostasIniciais={Object.fromEntries(t.respostas.map((r) => [r.questaoId, r.letra]))}
        questoes={naOrdem(itens, t).map(({ questao: q }) => ({
          id: q.id,
          tipo: q.tipo,
          disciplina: q.disciplina.nome,
          enunciado: q.enunciado,
          alternativas: q.alternativas,
        }))}
      />
    </div>
  );
}

/**
 * A ordem que este aluno vê nesta tentativa (fixa ou embaralhada pela semente
 * do id da tentativa): a mesma na prova, ao reabrir e na correção.
 */
function naOrdem<T extends { questao: { disciplina: { id: string } } }>(itens: T[], t: Tentativa): T[] {
  const comDisciplina = itens.map((item) => ({ item, disciplinaId: item.questao.disciplina.id }));
  return ordemDaTentativa(comDisciplina, t.simulado.ordemAluno, t.id).map((x) => x.item);
}

function duracao(inicio: Date, fim: Date): string {
  const min = Math.max(1, Math.round((fim.getTime() - inicio.getTime()) / 60_000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`;
}

async function Resultado({ tentativa: t }: { tentativa: Tentativa }) {
  const itensMontados = await prisma.simuladoQuestao.findMany({
    where: { simuladoId: t.simulado.id },
    orderBy: { ordem: "asc" },
    select: {
      questao: {
        select: {
          id: true,
          numero: true,
          tipo: true,
          enunciado: true,
          comentario: true,
          disciplina: { select: { id: true, nome: true } },
          alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true, correta: true } },
        },
      },
    },
  });
  const itens = naOrdem(itensMontados, t);
  const minhas = new Map(t.respostas.map((r) => [r.questaoId, r]));
  const acertos = t.acertos ?? 0;
  const total = t.total ?? itens.length;

  const porDisciplina = new Map<string, { nome: string; total: number; acertos: number; branco: number }>();
  for (const { questao: q } of itens) {
    const d = porDisciplina.get(q.disciplina.id) ?? { nome: q.disciplina.nome, total: 0, acertos: 0, branco: 0 };
    d.total++;
    const r = minhas.get(q.id);
    if (!r) d.branco++;
    else if (r.correta) d.acertos++;
    porDisciplina.set(q.disciplina.id, d);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link
          href={`/simulados/${t.simulado.id}`}
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          {t.simulado.titulo}
        </Link>
        <p className="mt-3 text-[15px] font-semibold text-apoio">{t.simulado.concurso.nome}</p>
        <h1 className="mt-1 text-[34px] font-semibold leading-tight tracking-[-0.025em]">Resultado</h1>
      </div>

      <section aria-label="Resumo" className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        {[
          { rotulo: "Acertos", valor: `${acertos} de ${total}` },
          { rotulo: "Aproveitamento", valor: `${total ? Math.round((acertos / total) * 100) : 0}%` },
          { rotulo: "Em branco", valor: String(total - t.respostas.filter((r) => r.correta !== null).length) },
          { rotulo: "Tempo usado", valor: t.finalizadaEm ? duracao(t.iniciadaEm, t.finalizadaEm) : "—" },
        ].map((n) => (
          <Cartao key={n.rotulo} className="px-6 py-5">
            <p className="text-[13px] text-secundario">{n.rotulo}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.02em]">{n.valor}</p>
          </Cartao>
        ))}
      </section>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Por disciplina</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-left text-[13px] font-semibold text-secundario">
                <th className="px-6 py-3 font-medium">Disciplina</th>
                <th className="px-4 py-3 text-right font-medium">Acertos</th>
                <th className="px-4 py-3 text-right font-medium">Em branco</th>
                <th className="px-6 py-3 text-right font-medium">%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda border-t border-borda">
              {[...porDisciplina.values()].map((d) => (
                <tr key={d.nome}>
                  <td className="px-6 py-3 font-medium">{d.nome}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {d.acertos} de {d.total}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-secundario">{d.branco}</td>
                  <td className="px-6 py-3 text-right font-semibold tabular-nums">
                    {Math.round((d.acertos / d.total) * 100)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>

      <h2 className="text-[19px] font-semibold tracking-[-0.01em]">Correção</h2>
      <ol className="flex flex-col gap-5">
        {itens.map(({ questao: q }, i) => {
          const minha = minhas.get(q.id);
          const certa = q.alternativas.find((a) => a.correta)?.letra;
          const certoErrado = q.tipo === "CERTO_ERRADO";
          const nome = (l?: string) => (certoErrado ? (l === "C" ? "Certo" : "Errado") : l);
          return (
            <li key={q.id}>
              <Cartao className="p-5 sm:p-7">
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-[13px] text-secundario">
                  <span>
                    <strong className="font-semibold text-tinta">Questão {i + 1}</strong> · Q {q.numero} ·{" "}
                    {q.disciplina.nome}
                  </span>
                  <span
                    className={`font-semibold ${!minha ? "text-secundario" : minha.correta ? "text-acerto" : "text-erro"}`}
                  >
                    {!minha ? "Em branco" : minha.correta ? "Acertou" : `Errou · gabarito ${nome(certa)}`}
                  </span>
                </div>
                <p className="mt-4 whitespace-pre-line font-serif text-[18px] leading-relaxed">{q.enunciado}</p>
                <ul className={`mt-5 ${certoErrado ? "flex flex-wrap gap-2.5" : "flex flex-col gap-2.5"}`}>
                  {q.alternativas.map((a) => {
                    const ehGabarito = a.correta;
                    const errouAqui = minha?.letra === a.letra && !a.correta;
                    return (
                      <li
                        key={a.letra}
                        className={`flex items-start gap-3 rounded-[10px] border px-4 py-3 ${
                          ehGabarito
                            ? "border-acerto bg-acerto-claro"
                            : errouAqui
                              ? "border-erro bg-erro-claro"
                              : "border-borda"
                        } ${certoErrado ? "min-w-36 flex-1 sm:flex-none" : ""}`}
                      >
                        {certoErrado ? null : (
                          <span
                            className={`flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-semibold ${
                              ehGabarito
                                ? "border-acerto bg-acerto text-white"
                                : errouAqui
                                  ? "border-erro bg-erro text-white"
                                  : "border-borda-forte"
                            }`}
                          >
                            {a.letra}
                          </span>
                        )}
                        <span
                          className={`flex-1 whitespace-pre-line pt-0.5 leading-normal ${certoErrado ? "font-semibold" : "font-serif text-base"}`}
                        >
                          {a.texto}
                        </span>
                        {ehGabarito ? (
                          <span className="pt-1 text-[13px] font-semibold text-acerto">Gabarito</span>
                        ) : null}
                        {errouAqui ? (
                          <span className="pt-1 text-[13px] font-semibold text-erro">Sua resposta</span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-5 rounded-[10px] border border-borda bg-superficie px-5 py-4">
                  <p className="text-[15px] font-semibold text-apoio">Comentário</p>
                  <p className="mt-2 whitespace-pre-line font-serif text-base leading-relaxed">
                    {q.comentario || "Esta questão ainda não tem comentário."}
                  </p>
                </div>
              </Cartao>
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap gap-3">
        <BotaoLink href={`/simulados/${t.simulado.id}` as Route}>Fazer de novo</BotaoLink>
        <BotaoLink href={`/cursos/${t.simulado.concurso.id}` as Route} variante="secundario">
          Voltar ao curso
        </BotaoLink>
      </div>
    </div>
  );
}
