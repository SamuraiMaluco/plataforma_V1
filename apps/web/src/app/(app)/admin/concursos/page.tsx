import { prisma } from "@app/db";
import { ROTULO_PUBLICACAO } from "@app/validators";
import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao, EstadoVazio } from "@/components/admin";
import { Cartao, Selo } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { FormConcurso } from "./form-concurso";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Concursos" };

export default async function PaginaConcursos() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const [concursos, disciplinas] = await Promise.all([
    prisma.concurso.findMany({
      orderBy: { nome: "asc" },
      select: {
        id: true,
        nome: true,
        status: true,
        disciplinas: { orderBy: { ordem: "asc" }, select: { disciplina: { select: { nome: true } } } },
        simulados: { select: { status: true } },
      },
    }),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Concursos e simulados"
        descricao="Cada concurso junta as disciplinas do edital e os simulados. As questões vêm do banco e podem se repetir entre concursos."
      />

      <Cartao>
        {concursos.length === 0 ? (
          <EstadoVazio titulo="Nenhum concurso ainda">Crie o primeiro no formulário abaixo.</EstadoVazio>
        ) : (
          <ul className="divide-y divide-borda">
            {concursos.map((c) => {
              const publicados = c.simulados.filter((s) => s.status === "PUBLICADO").length;
              return (
                <li key={c.id}>
                  <Link href={`/admin/concursos/${c.id}`} className="block px-5 py-4 hover:bg-superficie sm:px-6">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-semibold">{c.nome}</span>
                      <Selo tom={c.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[c.status]}</Selo>
                    </div>
                    <p className="mt-1 text-[13px] text-secundario">
                      {c.simulados.length} {c.simulados.length === 1 ? "simulado" : "simulados"}
                      {c.simulados.length > 0 ? ` (${publicados} publicado${publicados === 1 ? "" : "s"})` : ""} ·{" "}
                      {c.disciplinas.map((d) => d.disciplina.nome).join(", ")}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Cartao>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Novo concurso</h2>
        <FormConcurso disciplinas={disciplinas} />
      </Cartao>
    </div>
  );
}
