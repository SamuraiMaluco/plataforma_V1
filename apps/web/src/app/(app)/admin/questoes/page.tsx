import { type Prisma, prisma } from "@app/db";
import { ROTULO_STATUS, ROTULO_TIPO, STATUS_QUESTAO } from "@app/validators";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { rotuloOrigem } from "@/lib/rotulos";
import { exigirAdmin } from "@/lib/sessao";
import { SubabasBanco } from "../abas-admin";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Banco de questões" };

const POR_PAGINA = 30;
const filtrosSchema = z.object({
  // "FORA" = anuladas + desatualizadas (aba "Fora do ar").
  status: z
    .enum([...STATUS_QUESTAO, "FORA"])
    .optional()
    .catch(undefined),
  disciplina: z.uuid().optional().catch(undefined),
  concurso: z.uuid().optional().catch(undefined),
  busca: z.string().trim().max(100).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

const tomDoStatus = { RASCUNHO: "neutro", PUBLICADA: "acerto", ANULADA: "erro", DESATUALIZADA: "erro" } as const;

export default async function PaginaQuestoes({ searchParams }: PageProps<"/admin/questoes">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const brutos = await searchParams;
  const f = filtrosSchema.parse({
    status: brutos.status,
    disciplina: brutos.disciplina,
    concurso: brutos.concurso,
    busca: brutos.busca || undefined,
    pagina: brutos.pagina ?? 1,
  });

  // Concurso filtra pelas disciplinas do edital dele.
  const edital = f.concurso
    ? (
        await prisma.concursoDisciplina.findMany({ where: { concursoId: f.concurso }, select: { disciplinaId: true } })
      ).map((d) => d.disciplinaId)
    : null;

  const onde: Prisma.QuestaoWhereInput = {
    ...(f.status === "FORA"
      ? { status: { in: ["ANULADA" as const, "DESATUALIZADA" as const] } }
      : f.status
        ? { status: f.status }
        : {}),
    ...(f.disciplina ? { disciplinaId: f.disciplina } : edital ? { disciplinaId: { in: edital } } : {}),
    // Número da questão, ou trecho do enunciado ou de "onde caiu".
    ...(f.busca
      ? /^\d+$/.test(f.busca)
        ? { numero: Number(f.busca) }
        : {
            OR: [
              { enunciado: { contains: f.busca, mode: "insensitive" as const } },
              { ondeCaiu: { contains: f.busca, mode: "insensitive" as const } },
            ],
          }
      : {}),
  };

  const [questoes, total, disciplinas, concursos, porStatus] = await Promise.all([
    prisma.questao.findMany({
      where: onde,
      orderBy: { numero: "desc" },
      skip: (f.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        numero: true,
        tipo: true,
        status: true,
        enunciado: true,
        disciplina: { select: { nome: true } },
        ondeCaiu: true,
        _count: { select: { simulados: true } },
      },
    }),
    prisma.questao.count({ where: onde }),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.concurso.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    prisma.questao.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const contar = (...s: string[]) =>
    porStatus.filter((g) => s.includes(g.status)).reduce((t, g) => t + g._count._all, 0);
  // Abas por situação: o que o aluno vê, o que espera revisão e o que saiu do ar.
  const abasStatus = [
    { rotulo: "Todas", status: undefined, n: contar("PUBLICADA", "RASCUNHO", "ANULADA", "DESATUALIZADA") },
    { rotulo: "Publicadas", status: "PUBLICADA", n: contar("PUBLICADA") },
    { rotulo: "Rascunhos", status: "RASCUNHO", n: contar("RASCUNHO") },
    { rotulo: "Fora do ar", status: "FORA", n: contar("ANULADA", "DESATUALIZADA") },
  ] as const;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const temFiltro = Boolean(f.status || f.disciplina || f.concurso || f.busca);

  const linkPagina = (pagina: number) => {
    const p = new URLSearchParams();
    if (f.status) p.set("status", f.status);
    if (f.disciplina) p.set("disciplina", f.disciplina);
    if (f.concurso) p.set("concurso", f.concurso);
    if (f.busca) p.set("busca", f.busca);
    p.set("pagina", String(pagina));
    return `/admin/questoes?${p.toString()}` as const;
  };

  return (
    <div className="flex flex-col gap-6">
      <SubabasBanco />
      <CabecalhoSecao
        titulo="Banco de questões"
        descricao={`${total} ${total === 1 ? "questão" : "questões"}${temFiltro ? " com estes filtros" : ""}. Cada uma pode entrar em quantos simulados precisar.`}
        acao={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/importar"
              className="inline-flex min-h-11 items-center rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
            >
              Importar JSON
            </Link>
            <Link
              href="/admin/questoes/nova"
              className="inline-flex min-h-11 items-center rounded-lg bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
            >
              Nova questão
            </Link>
          </div>
        }
      />

      <nav aria-label="Situação" className="flex flex-wrap items-center gap-2 text-sm">
        {abasStatus.map((a) => {
          const ativa = a.status === f.status;
          const p = new URLSearchParams();
          if (a.status) p.set("status", a.status);
          if (f.disciplina) p.set("disciplina", f.disciplina);
          return (
            <Link
              key={a.rotulo}
              href={`/admin/questoes${p.size ? `?${p.toString()}` : ""}` as Route}
              aria-current={ativa ? "page" : undefined}
              className={`rounded-full border px-3 py-1 ${ativa ? "border-foco bg-foco-claro font-semibold text-foco" : "border-borda-forte hover:bg-[#eef2f7]"}`}
            >
              {a.rotulo} <span className="tabular-nums">({a.n})</span>
            </Link>
          );
        })}
        {contar("RASCUNHO") > 0 ? (
          <Link href="/admin/pendentes" className="ml-auto font-medium text-foco hover:text-foco-escuro">
            Revisar {contar("RASCUNHO")} {contar("RASCUNHO") === 1 ? "pendente" : "pendentes"} →
          </Link>
        ) : null}
      </nav>

      {/* Filtros por GET: dá para salvar o link de uma busca. Nada sensível vai na URL. */}
      <search>
        <form className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Busca
            <input
              name="busca"
              defaultValue={f.busca}
              placeholder="Trecho, onde caiu ou número"
              className="min-h-11 w-64 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Disciplina
            <select
              name="disciplina"
              defaultValue={f.disciplina ?? ""}
              className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
            >
              <option value="">Todas</option>
              {disciplinas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nome}
                </option>
              ))}
            </select>
          </label>
          {concursos.length > 0 ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Concurso
              <select
                name="concurso"
                defaultValue={f.concurso ?? ""}
                className="min-h-11 max-w-64 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              >
                <option value="">Todos</option>
                {concursos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Status
            <select
              name="status"
              defaultValue={f.status ?? ""}
              className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
            >
              <option value="">Todos</option>
              {STATUS_QUESTAO.map((s) => (
                <option key={s} value={s}>
                  {ROTULO_STATUS[s]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
          >
            Filtrar
          </button>
          {temFiltro ? (
            <Link
              href="/admin/questoes"
              className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-foco"
            >
              Limpar
            </Link>
          ) : null}
        </form>
      </search>

      <Cartao>
        {questoes.length === 0 ? (
          <EstadoVazio titulo={temFiltro ? "Nenhuma questão com estes filtros" : "Nenhuma questão ainda"}>
            {temFiltro ? "Tente outros filtros." : "Crie a primeira pelo botão Nova questão."}
          </EstadoVazio>
        ) : (
          <ul className="divide-y divide-borda">
            {questoes.map((q) => (
              <li key={q.id}>
                <Link href={`/admin/questoes/${q.id}`} className="block px-5 py-4 hover:bg-superficie sm:px-6">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-secundario">
                    <span className="font-semibold text-tinta">Q {q.numero}</span>
                    <Selo tom={tomDoStatus[q.status]}>{ROTULO_STATUS[q.status]}</Selo>
                    <span>{ROTULO_TIPO[q.tipo]}</span>
                    <span>{q.disciplina.nome}</span>
                    <span>{rotuloOrigem(q)}</span>
                    {q._count.simulados > 0 ? (
                      <span>
                        em {q._count.simulados} {q._count.simulados === 1 ? "simulado" : "simulados"}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 line-clamp-2 font-serif text-[15px] leading-relaxed">{q.enunciado}</p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Cartao>

      {paginas > 1 ? (
        <nav aria-label="Páginas" className="flex items-center justify-between gap-3 text-sm">
          {f.pagina > 1 ? (
            <Link href={linkPagina(f.pagina - 1)} className="font-medium text-foco">
              ← Anteriores
            </Link>
          ) : (
            <span />
          )}
          <span className="text-secundario">
            Página {f.pagina} de {paginas}
          </span>
          {f.pagina < paginas ? (
            <Link href={linkPagina(f.pagina + 1)} className="font-medium text-foco">
              Próximas →
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </div>
  );
}
