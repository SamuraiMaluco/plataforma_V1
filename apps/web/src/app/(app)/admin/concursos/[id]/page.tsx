import { prisma } from "@app/db";
import { formatarPreco, ROTULO_PUBLICACAO, rotuloAcesso } from "@app/validators";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoApagar, EstadoVazio } from "@/components/admin";
import { BotaoLink, Cartao, Selo } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { apagarConcurso } from "../acoes";
import { FormConcurso } from "../form-concurso";
import { FormSimulado } from "../form-simulado";
import { MateriaisCurso } from "./materiais";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.concurso.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      descricao: true,
      status: true,
      precoCentavos: true,
      acessoMeses: true,
      disciplinas: { orderBy: { ordem: "asc" }, select: { disciplinaId: true } },
      simulados: {
        orderBy: { criadoEm: "asc" },
        select: { id: true, titulo: true, status: true, tempoMinutos: true, _count: { select: { questoes: true } } },
      },
      _count: { select: { aulas: true, matriculas: true } },
      materiais: {
        orderBy: { ordem: "asc" },
        select: {
          id: true,
          titulo: true,
          arquivoNome: true,
          bytes: true,
          disciplina: { select: { nome: true } },
        },
      },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/concursos/[id]">) {
  await exigirAdmin();
  const c = await buscar((await params).id);
  return { title: c?.nome ?? "Curso" };
}

export default async function PaginaConcurso({ params }: PageProps<"/admin/concursos/[id]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const { id } = await params;
  const [c, disciplinas] = await Promise.all([
    buscar(id),
    prisma.disciplina.findMany({ orderBy: { nome: "asc" }, select: { id: true, nome: true } }),
  ]);
  if (!c) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/concursos" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todos os cursos
        </Link>
        <header className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{c.nome}</h1>
          <Selo tom={c.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[c.status]}</Selo>
        </header>
        <p className="mt-1 text-secundario">
          {c.precoCentavos === null
            ? "Fora do catálogo (sem preço)."
            : `${formatarPreco(c.precoCentavos)} · ${rotuloAcesso(c.acessoMeses)}`}
          {" · "}
          <Link href={`/admin/financeiro/pedidos?curso=${c.id}&status=PAGO`} className="font-medium text-foco">
            {c._count.matriculas} {c._count.matriculas === 1 ? "aluno" : "alunos"}
          </Link>
        </p>
        {c.descricao ? <p className="mt-1 max-w-3xl whitespace-pre-line text-secundario">{c.descricao}</p> : null}
      </div>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Materiais em PDF</h2>
        <MateriaisCurso
          concursoId={c.id}
          disciplinas={disciplinas.filter((d) => c.disciplinas.some((x) => x.disciplinaId === d.id))}
          materiais={c.materiais.map((m) => ({
            id: m.id,
            titulo: m.titulo,
            arquivoNome: m.arquivoNome,
            bytes: m.bytes,
            disciplina: m.disciplina?.nome ?? null,
          }))}
        />
      </Cartao>

      <Cartao className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div>
          <h2 className="text-[17px] font-semibold">Aulas do curso</h2>
          <p className="text-sm text-secundario">
            {c._count.aulas === 0
              ? "Nenhuma aula no curso ainda."
              : `${c._count.aulas} ${c._count.aulas === 1 ? "aula" : "aulas"} no curso.`}
          </p>
        </div>
        <BotaoLink href={`/admin/concursos/${c.id}/aulas` as Route} variante="secundario">
          Montar curso
        </BotaoLink>
      </Cartao>

      <Cartao>
        <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Simulados</h2>
        {c.simulados.length === 0 ? (
          <EstadoVazio titulo="Nenhum simulado ainda">
            Crie o primeiro abaixo e monte com questões do banco.
          </EstadoVazio>
        ) : (
          <ul className="divide-y divide-borda">
            {c.simulados.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/admin/concursos/${c.id}/simulados/${s.id}`}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-4 hover:bg-superficie sm:px-6"
                >
                  <span className="font-semibold">{s.titulo}</span>
                  <Selo tom={s.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[s.status]}</Selo>
                  <span className="text-[13px] text-secundario">
                    {s._count.questoes} {s._count.questoes === 1 ? "questão" : "questões"}
                    {s.tempoMinutos ? ` · ${s.tempoMinutos} min` : " · sem limite de tempo"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="border-t border-borda">
          <p className="px-5 pt-5 text-sm font-semibold sm:px-6">Novo simulado</p>
          <FormSimulado concursoId={c.id} />
        </div>
      </Cartao>

      <Cartao>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
          <h2 className="text-[17px] font-semibold">Dados do curso</h2>
          {c.simulados.length === 0 && c.materiais.length === 0 && c._count.matriculas === 0 ? (
            <BotaoApagar acao={apagarConcurso} id={c.id} descricao={`o curso ${c.nome}`} />
          ) : null}
        </div>
        <FormConcurso
          disciplinas={disciplinas}
          concurso={{
            id: c.id,
            nome: c.nome,
            descricao: c.descricao ?? "",
            status: c.status,
            disciplinaIds: c.disciplinas.map((d) => d.disciplinaId),
            preco: c.precoCentavos === null ? "" : (c.precoCentavos / 100).toFixed(2).replace(".", ","),
            acessoMeses: c.acessoMeses ? String(c.acessoMeses) : "",
          }}
        />
      </Cartao>
    </div>
  );
}
