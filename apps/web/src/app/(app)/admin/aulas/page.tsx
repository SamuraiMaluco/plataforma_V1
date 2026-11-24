import { type Prisma, prisma } from "@app/db";
import { ROTULO_PUBLICACAO, STATUS_PUBLICACAO } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { BotaoLink, Cartao, Selo } from "@/components/ui";
import { autoresDaEquipe, compiladosDosItens, compiladosDoTipo, filtrosComuns } from "@/lib/compilados";
import { exigirEquipe } from "@/lib/sessao";
import { BarraCompilados, BotaoCompilado } from "../compilados/componentes";
import { FiltrosAutorOrdem } from "../compilados/filtros";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Aulas" };

const POR_PAGINA = 30;
const filtrosSchema = z.object({
  status: z.enum(STATUS_PUBLICACAO).optional().catch(undefined),
  disciplina: z.uuid().optional().catch(undefined),
  busca: z.string().trim().max(100).optional().catch(undefined),
  pagina: z.coerce.number().int().min(1).max(10000).catch(1),
});

export default async function PaginaAulas({ searchParams }: PageProps<"/admin/aulas">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const brutos = await searchParams;
  const f = filtrosSchema.parse({
    status: brutos.status,
    disciplina: brutos.disciplina,
    busca: brutos.busca || undefined,
    pagina: brutos.pagina ?? 1,
  });
  const fc = filtrosComuns.parse({
    compilado: brutos.compilado,
    autor: brutos.autor || undefined,
    ordem: brutos.ordem,
  });
  const onde: Prisma.AulaWhereInput = {
    ...(fc.compilado ? { compilados: { some: { compiladoId: fc.compilado } } } : {}),
    ...(fc.autor ? { autorId: fc.autor } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.disciplina ? { disciplinaId: f.disciplina } : {}),
    ...(f.busca ? { titulo: { contains: f.busca, mode: "insensitive" as const } } : {}),
  };
  const [aulas, total, disciplinas, compilados, autores] = await Promise.all([
    prisma.aula.findMany({
      where: onde,
      orderBy: fc.ordem === "titulo" ? { titulo: "asc" } : { criadaEm: fc.ordem === "antigas" ? "asc" : "desc" },
      skip: (f.pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true,
        titulo: true,
        status: true,
        duracaoMinutos: true,
        materialNome: true,
        disciplina: { select: { nome: true } },
        assunto: { select: { nome: true } },
        autor: { select: { name: true } },
        _count: { select: { cursos: true } },
      },
    }),
    prisma.aula.count({ where: onde }),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
    compiladosDoTipo("AULAS"),
    autoresDaEquipe(),
  ]);
  const marcados = await compiladosDosItens(
    "AULAS",
    aulas.map((a) => a.id),
  );
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const temFiltro = Boolean(f.status || f.disciplina || f.busca || fc.autor || fc.compilado);
  const linkPagina = (pagina: number) => {
    const p = new URLSearchParams();
    if (f.status) p.set("status", f.status);
    if (f.disciplina) p.set("disciplina", f.disciplina);
    if (f.busca) p.set("busca", f.busca);
    if (fc.compilado) p.set("compilado", fc.compilado);
    if (fc.autor) p.set("autor", fc.autor);
    if (fc.ordem !== "recentes") p.set("ordem", fc.ordem);
    p.set("pagina", String(pagina));
    return `/admin/aulas?${p.toString()}` as const;
  };

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Aulas"
        descricao="Banco de aulas: cada aula é um vídeo do YouTube (não listado) de uma disciplina, com PDF opcional. Os concursos montam o curso escolhendo daqui."
        acao={<BotaoLink href="/admin/aulas/nova">Nova aula</BotaoLink>}
      />

      <Cartao>
        <BarraCompilados
          tipo="AULAS"
          base="/admin/aulas"
          compilados={compilados}
          ativo={fc.compilado}
          manter={{ disciplina: f.disciplina, status: f.status, busca: f.busca, autor: fc.autor }}
        />
        <search className="border-b border-borda px-5 py-4 sm:px-6">
          <form action="/admin/aulas" className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium">
              Busca
              <input
                name="busca"
                defaultValue={f.busca}
                placeholder="Trecho do título"
                className="min-h-11 min-w-48 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Disciplina
              <select
                name="disciplina"
                defaultValue={f.disciplina ?? ""}
                className="min-h-11 max-w-64 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              >
                <option value="">Todas</option>
                {disciplinas.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Status
              <select
                name="status"
                defaultValue={f.status ?? ""}
                className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-3 font-normal"
              >
                <option value="">Todos</option>
                {STATUS_PUBLICACAO.map((s) => (
                  <option key={s} value={s}>
                    {ROTULO_PUBLICACAO[s]}
                  </option>
                ))}
              </select>
            </label>
            <FiltrosAutorOrdem autores={autores} autor={fc.autor} ordem={fc.ordem} compilado={fc.compilado} />
            <button
              type="submit"
              className="min-h-11 rounded-lg border border-borda-forte bg-cartao px-4 font-semibold hover:bg-[#eef2f7]"
            >
              Filtrar
            </button>
            {temFiltro ? (
              <Link
                href="/admin/aulas"
                className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-foco"
              >
                Limpar
              </Link>
            ) : null}
          </form>
        </search>

        {aulas.length === 0 ? (
          <EstadoVazio
            titulo={
              fc.compilado ? "Compilado vazio" : temFiltro ? "Nenhuma aula com estes filtros" : "Nenhuma aula ainda"
            }
          >
            {fc.compilado ? (
              "Volte para todas as aulas e use “+ Compilado” nas que quiser juntar aqui."
            ) : temFiltro ? (
              "Tente outros filtros."
            ) : (
              <>
                Suba o vídeo no YouTube como <strong className="font-semibold">não listado</strong> e{" "}
                <Link href="/admin/aulas/nova" className="font-medium text-foco">
                  cadastre a primeira aula
                </Link>
                .
              </>
            )}
          </EstadoVazio>
        ) : (
          <>
            <p className="px-5 pt-4 text-sm text-secundario sm:px-6">
              {total} {total === 1 ? "aula" : "aulas"}
              {temFiltro ? " com estes filtros" : ""}.
            </p>
            <ul className="mt-2 divide-y divide-borda border-t border-borda">
              {aulas.map((a) => (
                <li key={a.id} className="flex items-center gap-2 pr-3 hover:bg-superficie sm:pr-4">
                  <Link
                    href={`/admin/aulas/${a.id}`}
                    className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-3.5 pl-5 sm:pl-6"
                  >
                    <span className="font-semibold">{a.titulo}</span>
                    <Selo tom={a.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[a.status]}</Selo>
                    <span className="w-full text-[13px] text-secundario">
                      {[
                        a.disciplina.nome,
                        a.assunto?.nome,
                        a.duracaoMinutos ? `${a.duracaoMinutos} min` : null,
                        a.materialNome ? "com PDF" : null,
                        a._count.cursos > 0
                          ? `em ${a._count.cursos} ${a._count.cursos === 1 ? "curso" : "cursos"}`
                          : null,
                        a.autor ? `por ${a.autor.name}` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </Link>
                  <BotaoCompilado
                    tipo="AULAS"
                    itemId={a.id}
                    itemTitulo={a.titulo}
                    compilados={compilados}
                    marcados={marcados[a.id] ?? []}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        {paginas > 1 ? (
          <nav
            aria-label="Páginas"
            className="flex items-center justify-between gap-3 border-t border-borda px-5 py-3 text-sm sm:px-6"
          >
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
      </Cartao>
    </div>
  );
}
