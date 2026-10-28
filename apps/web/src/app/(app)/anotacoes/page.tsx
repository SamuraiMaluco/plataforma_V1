import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Cartao } from "@/components/ui";
import { acessoDoAluno } from "@/lib/acesso";
import { exigirUsuario } from "@/lib/sessao";

export const instant = false;

export const metadata: Metadata = { title: "Anotações" };

const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });

export default async function Anotacoes() {
  const usuario = await exigirUsuario();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const [disciplinas, recentes] = await Promise.all([
    prisma.disciplina.findMany({
      // Matéria com conteúdo publicado, ou em que o aluno já escreveu.
      where: {
        // Matérias dos cursos dele (admin: as com conteúdo), mais as em que ele já escreveu.
        OR: [
          acesso.admin ? { questoes: { some: { status: "PUBLICADA" } } } : { id: { in: [...acesso.disciplinas] } },
          { notas: { some: { usuarioId: usuario.id } } },
        ],
      },
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        notas: {
          where: { usuarioId: usuario.id },
          orderBy: { atualizadaEm: "desc" },
          take: 1,
          select: { atualizadaEm: true },
        },
        _count: { select: { notas: { where: { usuarioId: usuario.id } } } },
      },
    }),
    prisma.nota.findMany({
      where: { usuarioId: usuario.id },
      orderBy: { atualizadaEm: "desc" },
      take: 5,
      select: { id: true, titulo: true, resumo: true, disciplina: { select: { id: true, nome: true } } },
    }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[34px] font-semibold leading-tight tracking-[-0.025em]">Anotações</h1>
        <p className="mt-1 text-secundario">
          Anotações rápidas por matéria: o macete, a regra, a pegadinha que você não quer esquecer. Só você vê.
        </p>
      </header>

      {recentes.length > 0 ? (
        <section aria-labelledby="recentes">
          <h2 id="recentes" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Continuar de onde parou
          </h2>
          <Cartao className="mt-2">
            <ul className="divide-y divide-borda">
              {recentes.map((n) => (
                <li key={n.id}>
                  <Link
                    href={`/anotacoes/${n.disciplina.id}?nota=${n.id}`}
                    className="flex flex-wrap items-baseline gap-x-3 px-5 py-3.5 hover:bg-superficie sm:px-6"
                  >
                    <span className="font-medium">{n.titulo}</span>
                    <span className="text-[13px] text-secundario">{n.disciplina.nome}</span>
                    {n.resumo ? (
                      <span className="w-full truncate font-serif text-sm text-secundario">{n.resumo}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </Cartao>
        </section>
      ) : null}

      {disciplinas.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Ainda não há matérias</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            As matérias dos seus cursos aparecem aqui para você anotar.
          </p>
        </Cartao>
      ) : (
        <section aria-labelledby="materias">
          <h2 id="materias" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-secundario">
            Matérias
          </h2>
          <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {disciplinas.map((d) => (
              <li key={d.id}>
                <Link href={`/anotacoes/${d.id}`} className="block h-full">
                  <Cartao className="flex h-full flex-col px-5 py-4 transition hover:border-borda-forte">
                    <span className="font-semibold">{d.nome}</span>
                    <span className="mt-auto pt-3 text-[13px] text-secundario">
                      {d._count.notas === 0
                        ? "Nenhuma anotação"
                        : `${d._count.notas} ${d._count.notas === 1 ? "anotação" : "anotações"} · ${quando.format(d.notas[0]?.atualizadaEm ?? new Date())}`}
                    </span>
                  </Cartao>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
