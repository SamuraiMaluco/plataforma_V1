import { prisma } from "@app/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { montarArvore } from "@/lib/arvore";
import { exigirEquipe } from "@/lib/sessao";
import { ArvoreAssuntos } from "./arvore-assuntos";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export async function generateMetadata({ params }: PageProps<"/admin/disciplinas/[id]">) {
  await exigirEquipe();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return { title: "Disciplina" };
  const d = await prisma.disciplina.findUnique({ where: { id }, select: { nome: true } });
  return { title: d?.nome ?? "Disciplina" };
}

export default async function PaginaDisciplina({ params }: PageProps<"/admin/disciplinas/[id]">) {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const { id } = await params;
  // Id que não é UUID viraria erro 500 no Postgres: tratamos como 404.
  if (!z.uuid().safeParse(id).success) notFound();

  const disciplina = await prisma.disciplina.findUnique({
    where: { id },
    select: {
      id: true,
      nome: true,
      assuntos: {
        orderBy: { nome: "asc" },
        select: { id: true, nome: true, paiId: true, _count: { select: { questoes: true } } },
      },
    },
  });
  if (!disciplina) notFound();

  const arvore = montarArvore(
    disciplina.assuntos.map((a) => ({ id: a.id, nome: a.nome, paiId: a.paiId, questoes: a._count.questoes })),
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/disciplinas" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todas as disciplinas
        </Link>
        <div className="mt-2">
          <CabecalhoSecao
            titulo={disciplina.nome}
            descricao="Até 3 níveis: assunto, subassunto e sub-subassunto. Assunto com questões não pode ser apagado."
          />
        </div>
      </div>
      <Cartao>
        <ArvoreAssuntos disciplinaId={disciplina.id} arvore={arvore} />
      </Cartao>
    </div>
  );
}
