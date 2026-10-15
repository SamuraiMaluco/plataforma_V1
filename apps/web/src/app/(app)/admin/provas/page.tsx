import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";
import { PainelProvas } from "./painel-provas";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Provas" };

export default async function PaginaProvas() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const [provas, bancas, orgaos] = await Promise.all([
    prisma.prova.findMany({
      orderBy: [{ ano: "desc" }, { cargo: "asc" }],
      select: {
        id: true,
        cargo: true,
        ano: true,
        escolaridade: true,
        bancaId: true,
        orgaoId: true,
        banca: { select: { sigla: true } },
        orgao: { select: { sigla: true, uf: true } },
        _count: { select: { questoes: true } },
      },
    }),
    prisma.banca.findMany({ orderBy: { sigla: "asc" }, select: { id: true, sigla: true, nome: true } }),
    prisma.orgao.findMany({ orderBy: { sigla: "asc" }, select: { id: true, sigla: true, nome: true, uf: true } }),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <CabecalhoSecao
        titulo="Provas"
        descricao="Uma prova junta banca, órgão, cargo e ano. Questão inédita não precisa de prova."
      />
      {bancas.length === 0 || orgaos.length === 0 ? (
        <Cartao className="px-6 py-6">
          <p className="font-semibold">Antes de criar provas</p>
          <p className="mt-1 text-secundario">
            Cadastre pelo menos uma{" "}
            <Link href="/admin/bancas" className="font-medium text-foco">
              banca
            </Link>{" "}
            e um{" "}
            <Link href="/admin/orgaos" className="font-medium text-foco">
              órgão
            </Link>
            .
          </p>
        </Cartao>
      ) : (
        <Cartao>
          <PainelProvas
            bancas={bancas}
            orgaos={orgaos.map((o) => ({ ...o, uf: o.uf ?? "" }))}
            provas={provas.map((p) => ({
              id: p.id,
              cargo: p.cargo,
              ano: p.ano,
              escolaridade: p.escolaridade,
              bancaId: p.bancaId,
              orgaoId: p.orgaoId,
              banca: p.banca.sigla,
              orgao: p.orgao.uf ? `${p.orgao.sigla}-${p.orgao.uf}` : p.orgao.sigla,
              questoes: p._count.questoes,
            }))}
          />
        </Cartao>
      )}
    </div>
  );
}
