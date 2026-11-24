import { prisma } from "@app/db";
import type { Metadata } from "next";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirEquipe } from "@/lib/sessao";
import { ListaDisciplinas } from "./lista-disciplinas";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Disciplinas" };

export default async function PaginaDisciplinas() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const disciplinas = await prisma.disciplina.findMany({
    orderBy: { nome: "asc" },
    select: { id: true, nome: true, _count: { select: { assuntos: true, questoes: true } } },
  });

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Disciplinas e assuntos"
        descricao="Cada disciplina tem uma árvore de assuntos. Clique numa disciplina para montar a árvore."
      />
      <Cartao>
        <ListaDisciplinas
          disciplinas={disciplinas.map((d) => ({
            id: d.id,
            nome: d.nome,
            assuntos: d._count.assuntos,
            questoes: d._count.questoes,
          }))}
        />
      </Cartao>
    </div>
  );
}
