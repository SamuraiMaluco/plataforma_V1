import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Cartao } from "@/components/ui";
import { acessoDoAluno } from "@/lib/acesso";
import { exigirUsuario } from "@/lib/sessao";
import { ProgressoAulas } from "../cursos/progresso";
import { type Dia, GraficoDias } from "./grafico-dias";

export const instant = false;

export const metadata: Metadata = { title: "Desempenho" };

const DIAS = 30;
const FUSO = "America/Sao_Paulo";

// As consultas juntam as respostas das questões avulsas e dos simulados
// finalizados. Datas do banco são UTC; o dia conta no horário de Brasília.

type PorDisciplina = {
  id: string;
  nome: string;
  respondidas: bigint;
  acertos: bigint;
  distintas: bigint;
  publicadas: bigint;
};
type PorAssunto = {
  id: string;
  nome: string;
  disciplina: string;
  disciplinaId: string;
  respondidas: bigint;
  acertos: bigint;
};
type PorDia = { dia: Date; respondidas: bigint; acertos: bigint };

export default async function PaginaDesempenho() {
  const usuario = await exigirUsuario();
  const u = usuario.id;

  const [disciplinas, assuntos, dias, simulados] = await Promise.all([
    prisma.$queryRaw<PorDisciplina[]>`
      WITH r AS (
        SELECT re."questaoId", re.correta FROM respostas re WHERE re."usuarioId" = ${u}
        UNION ALL
        SELECT rs."questaoId", rs.correta FROM respostas_simulado rs
          JOIN tentativas t ON t.id = rs."tentativaId"
          WHERE t."usuarioId" = ${u} AND rs.correta IS NOT NULL
      )
      SELECT d.id, d.nome,
        count(*) AS respondidas,
        count(*) FILTER (WHERE r.correta) AS acertos,
        count(DISTINCT r."questaoId") AS distintas,
        (SELECT count(*) FROM questoes p WHERE p."disciplinaId" = d.id AND p.status = 'PUBLICADA') AS publicadas
      FROM r JOIN questoes q ON q.id = r."questaoId" JOIN disciplinas d ON d.id = q."disciplinaId"
      GROUP BY d.id, d.nome
      ORDER BY d.nome`,
    prisma.$queryRaw<PorAssunto[]>`
      WITH r AS (
        SELECT re."questaoId", re.correta FROM respostas re WHERE re."usuarioId" = ${u}
        UNION ALL
        SELECT rs."questaoId", rs.correta FROM respostas_simulado rs
          JOIN tentativas t ON t.id = rs."tentativaId"
          WHERE t."usuarioId" = ${u} AND rs.correta IS NOT NULL
      )
      SELECT a.id, a.nome, d.nome AS disciplina, d.id AS "disciplinaId",
        count(*) AS respondidas, count(*) FILTER (WHERE r.correta) AS acertos
      FROM r JOIN questoes_assuntos qa ON qa."questaoId" = r."questaoId"
        JOIN assuntos a ON a.id = qa."assuntoId" JOIN disciplinas d ON d.id = a."disciplinaId"
      GROUP BY a.id, a.nome, d.nome, d.id
      HAVING count(*) >= 3
      ORDER BY count(*) FILTER (WHERE r.correta)::float / count(*) ASC, count(*) DESC
      LIMIT 5`,
    prisma.$queryRaw<PorDia[]>`
      WITH r AS (
        SELECT re."criadaEm" AS em, re.correta FROM respostas re WHERE re."usuarioId" = ${u}
        UNION ALL
        SELECT t."finalizadaEm", rs.correta FROM respostas_simulado rs
          JOIN tentativas t ON t.id = rs."tentativaId"
          WHERE t."usuarioId" = ${u} AND rs.correta IS NOT NULL
      )
      SELECT date_trunc('day', (em AT TIME ZONE 'UTC') AT TIME ZONE ${FUSO})::date AS dia,
        count(*) AS respondidas, count(*) FILTER (WHERE correta) AS acertos
      FROM r GROUP BY 1 ORDER BY 1`,
    prisma.tentativa.findMany({
      where: { usuarioId: u, finalizadaEm: { not: null } },
      orderBy: { finalizadaEm: "desc" },
      take: 8,
      select: {
        id: true,
        finalizadaEm: true,
        acertos: true,
        total: true,
        simulado: { select: { titulo: true, concurso: { select: { nome: true } } } },
      },
    }),
  ]);

  const n = (v: bigint | number) => Number(v);
  const respondidas = disciplinas.reduce((t, d) => t + n(d.respondidas), 0);
  const acertos = disciplinas.reduce((t, d) => t + n(d.acertos), 0);

  // Dias de estudo e sequência, no calendário de Brasília.
  const chave = (d: Date) => d.toISOString().slice(0, 10);
  const estudados = new Map(dias.map((d) => [chave(d.dia), d]));
  const hoje = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(new Date())}T00:00:00Z`);
  const menos = (base: Date, k: number) => new Date(base.getTime() - k * 86_400_000);
  let sequencia = 0;
  // Hoje ainda sem estudo não quebra a sequência de ontem.
  for (let k = estudados.has(chave(hoje)) ? 0 : 1; estudados.has(chave(menos(hoje, k))); k++) sequencia++;

  const rotuloDia = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "UTC" });
  const serie: Dia[] = Array.from({ length: DIAS }, (_, i) => {
    const d = menos(hoje, DIAS - 1 - i);
    const linha = estudados.get(chave(d));
    return {
      dia: chave(d),
      rotulo: rotuloDia.format(d),
      respondidas: linha ? n(linha.respondidas) : 0,
      acertos: linha ? n(linha.acertos) : 0,
    };
  });
  const quando = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: FUSO });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Desempenho</h1>
        <p className="mt-1 text-secundario">
          Questões avulsas e simulados finalizados, tudo junto. Aulas assistidas no fim.
        </p>
      </header>

      {respondidas === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Seu desempenho aparece aqui</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Resolva algumas questões ou faça um simulado: o progresso por matéria e os assuntos para revisar vêm daí.
          </p>
          <Link href="/questoes" className="mt-4 inline-block font-semibold text-foco hover:text-foco-escuro">
            Ir para Praticar
          </Link>
        </Cartao>
      ) : (
        <>
          <section aria-label="Resumo" className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-4">
            {[
              { rotulo: "Respondidas", valor: respondidas.toLocaleString("pt-BR") },
              { rotulo: "Aproveitamento", valor: `${Math.round((acertos / respondidas) * 100)}%` },
              { rotulo: "Dias de estudo", valor: String(estudados.size) },
              { rotulo: "Sequência", valor: `${sequencia} ${sequencia === 1 ? "dia" : "dias"}` },
            ].map((x) => (
              <Cartao key={x.rotulo} className="px-6 py-5">
                <p className="text-[13px] text-secundario">{x.rotulo}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.02em]">{x.valor}</p>
              </Cartao>
            ))}
          </section>

          <Cartao className="p-5 sm:p-6">
            <GraficoDias dias={serie} />
          </Cartao>

          <Cartao>
            <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Por matéria</h2>
            <ul className="divide-y divide-borda">
              {disciplinas.map((d) => {
                const pct = Math.round((n(d.acertos) / n(d.respondidas)) * 100);
                const publicadas = n(d.publicadas);
                const progresso = publicadas ? Math.min(100, Math.round((n(d.distintas) / publicadas) * 100)) : 0;
                return (
                  <li
                    key={d.id}
                    className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-2 px-5 py-4 sm:grid-cols-[1fr_200px_90px] sm:items-center sm:px-6"
                  >
                    <span className="font-medium">{d.nome}</span>
                    <span>
                      <span className="flex justify-between text-[12px] text-secundario">
                        <span>Progresso</span>
                        <span className="tabular-nums">
                          {n(d.distintas)} de {publicadas}
                        </span>
                      </span>
                      {/* biome-ignore lint/a11y/useSemanticElements: <meter> nativo não aceita o visual da barra fina. */}
                      <span
                        role="meter"
                        aria-label={`Progresso em ${d.nome}`}
                        aria-valuenow={progresso}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-1 block h-1.5 overflow-hidden rounded-full bg-trilho"
                      >
                        <span className="block h-full rounded-full bg-foco" style={{ width: `${progresso}%` }} />
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block text-lg font-semibold tabular-nums">{pct}%</span>
                      <span className="block text-[12px] text-secundario tabular-nums">
                        de {n(d.respondidas)} {n(d.respondidas) === 1 ? "resposta" : "respostas"}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </Cartao>

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
            <Cartao>
              <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
                Assuntos para revisar
              </h2>
              {assuntos.length === 0 ? (
                <p className="px-5 py-6 text-sm text-secundario sm:px-6">
                  Responda pelo menos 3 questões de um assunto para ele aparecer aqui.
                </p>
              ) : (
                <ul className="divide-y divide-borda">
                  {assuntos.map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/questoes?disciplina=${a.disciplinaId}&assunto=${a.id}&situacao=erradas`}
                        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-superficie sm:px-6"
                      >
                        <span>
                          <span className="block font-medium">{a.nome}</span>
                          <span className="block text-[12px] text-secundario">{a.disciplina}</span>
                        </span>
                        <span className="text-right tabular-nums">
                          <span className="block font-semibold">
                            {Math.round((n(a.acertos) / n(a.respondidas)) * 100)}%
                          </span>
                          <span className="block text-[12px] text-secundario">{n(a.respondidas)} respostas</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>

            <Cartao>
              <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">
                Últimos simulados
              </h2>
              {simulados.length === 0 ? (
                <p className="px-5 py-6 text-sm text-secundario sm:px-6">
                  Nenhum simulado finalizado ainda.{" "}
                  <Link href="/simulados" className="font-medium text-foco">
                    Ver simulados
                  </Link>
                </p>
              ) : (
                <ul className="divide-y divide-borda">
                  {simulados.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`/simulados/tentativas/${t.id}`}
                        className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-superficie sm:px-6"
                      >
                        <span>
                          <span className="block font-medium">{t.simulado.titulo}</span>
                          <span className="block text-[12px] text-secundario">
                            {t.simulado.concurso.nome} · {t.finalizadaEm ? quando.format(t.finalizadaEm) : ""}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">
                          {t.total ? `${Math.round(((t.acertos ?? 0) / t.total) * 100)}%` : "—"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Cartao>
          </div>
        </>
      )}

      <ProgressoAulas usuarioId={usuario.id} acesso={await acessoDoAluno(usuario.id, usuario.papel)} />
    </div>
  );
}
