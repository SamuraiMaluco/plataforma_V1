import { prisma } from "@app/db";
import { revisarQuestao } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { caminhos } from "@/lib/arvore";
import { rotuloOrigem } from "@/lib/rotulos";
import { exigirAdmin } from "@/lib/sessao";
import { PreviaQuestao } from "../questoes/previa-questao";
import { AcoesRevisao, PublicarLimpas } from "./painel-revisao";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Pendentes" };

const MAX_LISTA = 300;

export default async function PaginaPendentes({ searchParams }: PageProps<"/admin/pendentes">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const busca = await searchParams;
  const disciplinaId = z.uuid().safeParse(busca.disciplina).success ? (busca.disciplina as string) : undefined;
  const q = z.uuid().safeParse(busca.q).success ? (busca.q as string) : undefined;

  const onde = { status: "RASCUNHO" as const, ...(disciplinaId ? { disciplinaId } : {}) };
  const [lista, total, porDisciplina] = await Promise.all([
    prisma.questao.findMany({
      where: onde,
      // Na ordem em que entraram: quem importou um compilado revisa na ordem do arquivo.
      orderBy: { numero: "asc" },
      take: MAX_LISTA,
      select: {
        id: true,
        numero: true,
        tipo: true,
        enunciado: true,
        comentario: true,
        disciplina: { select: { nome: true } },
        alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true, correta: true } },
        _count: { select: { assuntos: true } },
      },
    }),
    prisma.questao.count({ where: onde }),
    prisma.questao.groupBy({ by: ["disciplinaId"], where: { status: "RASCUNHO" }, _count: { _all: true } }),
  ]);
  const disciplinas = await prisma.disciplina.findMany({
    where: { id: { in: porDisciplina.map((d) => d.disciplinaId) } },
    orderBy: { nome: "asc" },
    select: { id: true, nome: true },
  });

  const revisadas = lista.map((item) => ({
    item,
    revisao: revisarQuestao({ ...item, assuntos: item._count.assuntos }),
  }));
  const limpas = revisadas.filter((r) => r.revisao.bloqueios.length === 0 && r.revisao.avisos.length === 0);
  const indice = Math.max(0, q ? revisadas.findIndex((r) => r.item.id === q) : 0);
  const atual = revisadas[indice];
  const proximaId = revisadas[indice + 1]?.item.id ?? revisadas[indice - 1]?.item.id ?? null;

  const detalhe = atual
    ? await prisma.questao.findUnique({
        where: { id: atual.item.id },
        select: {
          ano: true,
          banca: { select: { sigla: true } },
          orgao: { select: { sigla: true, uf: true } },
          assuntos: { select: { assunto: { select: { id: true, nome: true, paiId: true, disciplinaId: true } } } },
        },
      })
    : null;
  // Caminho completo do assunto ("Sintaxe › Crase") para o revisor conferir onde a questão vai cair.
  const caminhoAssuntos = detalhe?.assuntos.length
    ? await (async () => {
        const todos = await prisma.assunto.findMany({
          where: { disciplinaId: detalhe.assuntos[0]?.assunto.disciplinaId },
          select: { id: true, nome: true, paiId: true },
        });
        const nomes = caminhos(todos);
        return detalhe.assuntos.map((a) => nomes.get(a.assunto.id) ?? a.assunto.nome);
      })()
    : [];

  const filtro = disciplinaId ? `disciplina=${disciplinaId}` : "";
  const link = (id: string) => `/admin/pendentes?${filtro ? `${filtro}&` : ""}q=${id}` as const;

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Pendentes"
        descricao={
          total === 0
            ? "Nenhuma questão esperando revisão."
            : `${total} ${total === 1 ? "questão esperando" : "questões esperando"} revisão. Confira como o aluno vai ver e publique.`
        }
        acao={<PublicarLimpas ids={limpas.map((l) => l.item.id)} />}
      />

      {disciplinas.length > 1 ? (
        <nav aria-label="Filtrar por disciplina" className="flex flex-wrap gap-2 text-sm">
          <Link
            href="/admin/pendentes"
            className={`rounded-full border px-3 py-1 ${!disciplinaId ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
          >
            Todas
          </Link>
          {disciplinas.map((d) => (
            <Link
              key={d.id}
              href={`/admin/pendentes?disciplina=${d.id}`}
              className={`rounded-full border px-3 py-1 ${disciplinaId === d.id ? "border-foco bg-foco-claro text-foco" : "border-borda-forte"}`}
            >
              {d.nome} ({porDisciplina.find((p) => p.disciplinaId === d.id)?._count._all ?? 0})
            </Link>
          ))}
        </nav>
      ) : null}

      {!atual ? (
        <Cartao>
          <EstadoVazio titulo="Tudo revisado">
            Questões importadas ou salvas como rascunho aparecem aqui para revisão.{" "}
            <Link href="/admin/importar" className="font-medium text-foco">
              Importar um arquivo
            </Link>
          </EstadoVazio>
        </Cartao>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <Cartao className="lg:sticky lg:top-6">
            <ol aria-label="Questões pendentes" className="max-h-[70vh] divide-y divide-borda overflow-y-auto">
              {revisadas.map(({ item, revisao }) => (
                <li key={item.id}>
                  <Link
                    href={link(item.id)}
                    aria-current={item.id === atual.item.id ? "true" : undefined}
                    className={`block px-4 py-3 ${item.id === atual.item.id ? "bg-foco-claro" : "hover:bg-superficie"}`}
                  >
                    <span className="flex items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold">Q {item.numero}</span>
                      {revisao.bloqueios.length > 0 ? (
                        <Selo tom="erro">
                          {revisao.bloqueios.length} {revisao.bloqueios.length === 1 ? "pendência" : "pendências"}
                        </Selo>
                      ) : revisao.avisos.length > 0 ? (
                        <Selo tom="neutro">
                          {revisao.avisos.length} {revisao.avisos.length === 1 ? "aviso" : "avisos"}
                        </Selo>
                      ) : (
                        <Selo tom="acerto">Pronta</Selo>
                      )}
                    </span>
                    <span className="mt-0.5 block text-[12px] text-secundario">{item.disciplina.nome}</span>
                    <span className="mt-1 line-clamp-2 block font-serif text-sm">{item.enunciado}</span>
                  </Link>
                </li>
              ))}
            </ol>
            {total > MAX_LISTA ? (
              <p className="border-t border-borda px-4 py-2 text-[12px] text-secundario">
                Mostrando as {MAX_LISTA} primeiras de {total}.
              </p>
            ) : null}
          </Cartao>

          <div className="flex flex-col gap-4">
            <Cartao className="flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[17px] font-semibold">
                  Revisando Q {atual.item.numero}{" "}
                  <span className="text-sm font-normal text-secundario">
                    ({indice + 1} de {revisadas.length})
                  </span>
                </h2>
              </div>
              {atual.revisao.bloqueios.length > 0 ? (
                <div
                  role="alert"
                  className="rounded-lg border border-erro/30 bg-erro-claro px-4 py-3 text-sm text-erro"
                >
                  <p className="font-semibold">Antes de publicar, corrija no editor:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {atual.revisao.bloqueios.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="rounded-lg border border-acerto/30 bg-acerto-claro px-4 py-3 text-sm text-acerto">
                  Tem tudo o que precisa para publicar.
                </p>
              )}
              {atual.revisao.avisos.length > 0 ? (
                <div className="rounded-lg border border-borda bg-superficie px-4 py-3 text-sm">
                  <p className="font-semibold">Confira a formatação:</p>
                  <ul className="mt-1 list-disc pl-5 text-secundario">
                    {atual.revisao.avisos.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <AcoesRevisao
                key={atual.item.id}
                id={atual.item.id}
                proximaId={proximaId}
                bloqueada={atual.revisao.bloqueios.length > 0}
                filtro={filtro}
              />
            </Cartao>

            <section aria-label="Como o aluno vai ver">
              <p className="mb-2 text-[13px] font-medium uppercase tracking-[0.04em] text-secundario">
                Como o aluno vai ver (depois de responder)
              </p>
              <PreviaQuestao
                numero={atual.item.numero}
                tipo={atual.item.tipo}
                enunciado={atual.item.enunciado}
                comentario={atual.item.comentario ?? ""}
                alternativas={atual.item.alternativas}
                gabarito={
                  atual.item.tipo === "CERTO_ERRADO"
                    ? ((atual.item.alternativas.find((a) => a.correta)?.letra as "C" | "E" | undefined) ?? "")
                    : ""
                }
                disciplina={atual.item.disciplina.nome}
                assuntos={caminhoAssuntos}
                origem={detalhe ? rotuloOrigem(detalhe) : "Inédita"}
              />
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
