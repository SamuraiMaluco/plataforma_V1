import { prisma } from "@app/db";
import { ROTULO_PUBLICACAO } from "@app/validators";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { BotaoApagar } from "@/components/admin";
import { Aviso, Cartao, Selo } from "@/components/ui";
import { exigirEquipe } from "@/lib/sessao";
import { carregarOpcoes } from "../../questoes/opcoes";
import { apagarAula } from "../acoes";
import { FormAula } from "../form-aula";
import { MaterialAula } from "../material";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

async function buscar(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  return prisma.aula.findUnique({
    where: { id },
    select: {
      id: true,
      titulo: true,
      descricao: true,
      disciplinaId: true,
      assuntoId: true,
      videoId: true,
      duracaoMinutos: true,
      status: true,
      materialNome: true,
      materialBytes: true,
      cursos: { select: { concurso: { select: { id: true, nome: true } } } },
    },
  });
}

export async function generateMetadata({ params }: PageProps<"/admin/aulas/[id]">) {
  await exigirEquipe();
  const a = await buscar((await params).id);
  return { title: a?.titulo ?? "Aula" };
}

export default async function PaginaAula({ params, searchParams }: PageProps<"/admin/aulas/[id]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const [a, opcoes] = await Promise.all([buscar(id), carregarOpcoes()]);
  if (!a) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/aulas" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todas as aulas
        </Link>
        <header className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">{a.titulo}</h1>
          <Selo tom={a.status === "PUBLICADO" ? "acerto" : "neutro"}>{ROTULO_PUBLICACAO[a.status]}</Selo>
        </header>
      </div>
      {busca.nova ? <Aviso tipo="sucesso">Aula criada. Se quiser, anexe o PDF abaixo.</Aviso> : null}

      <Cartao className="p-5 sm:p-6">
        <FormAula
          opcoes={opcoes}
          inicial={{
            id: a.id,
            titulo: a.titulo,
            descricao: a.descricao ?? "",
            disciplinaId: a.disciplinaId,
            assuntoId: a.assuntoId ?? "",
            video: a.videoId ? `https://youtu.be/${a.videoId}` : "",
            duracaoMinutos: a.duracaoMinutos ? String(a.duracaoMinutos) : "",
            status: a.status,
          }}
        />
      </Cartao>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <Cartao>
          <h2 className="border-b border-borda px-5 pt-5 pb-4 text-[17px] font-semibold sm:px-6">Material em PDF</h2>
          <div className="p-5 sm:p-6">
            <MaterialAula
              aulaId={a.id}
              atual={a.materialNome ? { nome: a.materialNome, bytes: a.materialBytes ?? 0 } : null}
            />
          </div>
        </Cartao>

        <Cartao>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda px-5 pt-5 pb-4 sm:px-6">
            <h2 className="text-[17px] font-semibold">Em quais cursos</h2>
            {a.cursos.length === 0 ? (
              <BotaoApagar acao={apagarAula} id={a.id} descricao={`a aula ${a.titulo}`} />
            ) : null}
          </div>
          {a.cursos.length === 0 ? (
            <p className="p-5 text-sm text-secundario sm:p-6">
              Em nenhum curso ainda. Abra um curso e, num módulo, use “Adicionar aula” › “Usar aula que já existe”.
            </p>
          ) : (
            <ul className="divide-y divide-borda">
              {a.cursos.map(({ concurso }) => (
                <li key={concurso.id}>
                  <Link
                    href={`/admin/concursos/${concurso.id}#conteudo`}
                    className="block px-5 py-3 font-medium hover:bg-superficie sm:px-6"
                  >
                    {concurso.nome}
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
