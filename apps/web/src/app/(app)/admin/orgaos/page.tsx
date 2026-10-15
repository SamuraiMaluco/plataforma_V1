import { prisma } from "@app/db";
import type { Metadata } from "next";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { PainelOrgaos } from "./painel-orgaos";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Órgãos" };

export default async function PaginaOrgaos() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const orgaos = await prisma.orgao.findMany({
    orderBy: [{ esfera: "asc" }, { sigla: "asc" }, { uf: "asc" }],
    select: { id: true, nome: true, sigla: true, esfera: true, uf: true, _count: { select: { questoes: true } } },
  });
  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Órgãos"
        descricao="Etiqueta de origem da questão. Órgão estadual e municipal levam a UF."
      />
      <Cartao>
        <PainelOrgaos
          orgaos={orgaos.map((o) => ({
            id: o.id,
            nome: o.nome,
            sigla: o.sigla,
            esfera: o.esfera,
            uf: o.uf ?? "",
            questoes: o._count.questoes,
          }))}
        />
      </Cartao>
    </div>
  );
}
