import { prisma } from "@app/db";
import type { Metadata } from "next";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { PainelBancas } from "./painel-bancas";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Bancas" };

export default async function PaginaBancas() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const bancas = await prisma.banca.findMany({
    orderBy: { sigla: "asc" },
    select: { id: true, nome: true, sigla: true, _count: { select: { questoes: true } } },
  });
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao titulo="Bancas" descricao="Etiqueta de origem da questão: Cebraspe, FGV, FCC, Vunesp…" />
      <Cartao>
        <PainelBancas
          bancas={bancas.map((b) => ({ id: b.id, nome: b.nome, sigla: b.sigla, questoes: b._count.questoes }))}
        />
      </Cartao>
    </div>
  );
}
