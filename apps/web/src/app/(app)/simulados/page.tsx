import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { SetaVoltar } from "@/components/seta-voltar";
import { Cartao, Selo } from "@/components/ui";
import { acessoDoAluno } from "@/lib/acesso";
import { exigirUsuario } from "@/lib/sessao";

// Depende do aluno (tentativas dele): a página espera pelos dados.
export const instant = false;

export const metadata: Metadata = { title: "Simulados" };

export default async function PaginaSimulados() {
  const usuario = await exigirUsuario();
  const acesso = await acessoDoAluno(usuario.id, usuario.papel);
  const concursos = await prisma.concurso.findMany({
    where: {
      status: "PUBLICADO",
      // Só os cursos que o aluno tem.
      ...(acesso.admin ? {} : { id: { in: [...acesso.cursos] } }),
      simulados: { some: { status: "PUBLICADO", questoes: { some: {} } } },
    },
    orderBy: { nome: "asc" },
    select: {
      id: true,
      nome: true,
      descricao: true,
      simulados: {
        where: { status: "PUBLICADO", questoes: { some: {} } },
        orderBy: { criadoEm: "asc" },
        select: {
          id: true,
          titulo: true,
          tempoMinutos: true,
          _count: { select: { questoes: true } },
          tentativas: {
            where: { usuarioId: usuario.id },
            orderBy: { iniciadaEm: "desc" },
            // As mais recentes bastam para o resumo (a em andamento é sempre a mais nova).
            take: 20,
            select: { finalizadaEm: true, acertos: true, total: true },
          },
        },
      },
    },
  });

  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link
          href="/cursos"
          className="inline-flex items-center gap-1 text-sm font-medium text-foco hover:text-foco-escuro"
        >
          <SetaVoltar />
          Cursos
        </Link>
        <h1 className="mt-2 text-[34px] font-semibold leading-tight tracking-[-0.025em]">Simulados</h1>
        <p className="mt-1 text-secundario">Provas montadas para cada curso, com tempo e resultado por disciplina.</p>
      </header>

      {concursos.length === 0 ? (
        <Cartao className="px-6 py-10 text-center">
          <h2 className="text-[17px] font-semibold">Nenhum simulado nos seus cursos ainda</h2>
          <p className="mx-auto mt-2 max-w-md text-secundario">
            Os simulados aparecem aqui quando a equipe publicar os do seu curso. Ainda sem curso?{" "}
            <Link href="/cursos/catalogo" className="font-medium text-foco">
              Ver cursos
            </Link>
            .
          </p>
        </Cartao>
      ) : (
        concursos.map((c) => (
          <section key={c.id} aria-labelledby={`concurso-${c.id}`}>
            <h2 id={`concurso-${c.id}`} className="text-[19px] font-semibold tracking-[-0.01em]">
              {c.nome}
            </h2>
            {c.descricao ? <p className="mt-0.5 text-sm text-secundario">{c.descricao}</p> : null}
            <Cartao className="mt-3">
              <ul className="divide-y divide-borda">
                {c.simulados.map((s) => {
                  const emAndamento = s.tentativas.some((t) => !t.finalizadaEm);
                  const feitas = s.tentativas.filter((t) => t.finalizadaEm && t.total);
                  const ultima = feitas[0];
                  return (
                    <li key={s.id}>
                      <Link
                        href={`/simulados/${s.id}`}
                        className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 hover:bg-superficie sm:px-6"
                      >
                        <span className="font-semibold">{s.titulo}</span>
                        <span className="text-[13px] text-secundario">
                          {s._count.questoes} questões ·{" "}
                          {s.tempoMinutos ? `${s.tempoMinutos} min` : "sem limite de tempo"}
                        </span>
                        <span className="ml-auto flex items-center gap-3 text-[13px]">
                          {emAndamento ? <Selo tom="foco">Em andamento</Selo> : null}
                          {ultima?.total ? (
                            <span className="text-secundario">
                              Última: {ultima.acertos ?? 0} de {ultima.total} (
                              {Math.round(((ultima.acertos ?? 0) / ultima.total) * 100)}%)
                            </span>
                          ) : !emAndamento ? (
                            <span className="text-secundario">Não feito</span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Cartao>
          </section>
        ))
      )}
    </div>
  );
}
