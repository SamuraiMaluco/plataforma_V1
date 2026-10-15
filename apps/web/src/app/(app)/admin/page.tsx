import { prisma } from "@app/db";
import type { Metadata } from "next";
import Link from "next/link";
import { Cartao } from "@/components/ui";
import { exigirAdmin } from "@/lib/sessao";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Administração" };

export default async function VisaoGeral() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirAdmin();
  const [porStatus, disciplinas, assuntos, provas, bancas, orgaos] = await Promise.all([
    prisma.questao.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.disciplina.count(),
    prisma.assunto.count(),
    prisma.prova.count(),
    prisma.banca.count(),
    prisma.orgao.count(),
  ]);
  const contar = (s: string) => porStatus.find((g) => g.status === s)?._count._all ?? 0;
  const total = porStatus.reduce((soma, g) => soma + g._count._all, 0);

  const numeros = [
    { rotulo: "Questões publicadas", valor: contar("PUBLICADA"), apoio: `${contar("RASCUNHO")} em rascunho` },
    { rotulo: "Disciplinas", valor: disciplinas, apoio: `${assuntos} assuntos` },
    { rotulo: "Provas", valor: provas, apoio: `${bancas} bancas, ${orgaos} órgãos` },
  ];

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.025em]">Visão geral</h1>
          <p className="mt-1 text-secundario">
            {total === 0 ? "Nenhuma questão cadastrada ainda." : `${total} questões no total.`}
          </p>
        </div>
        <Link
          href="/admin/questoes/nova"
          className="inline-flex min-h-11 items-center rounded-lg bg-foco px-5 font-semibold text-white hover:bg-foco-escuro"
        >
          Nova questão
        </Link>
      </header>

      <section aria-label="Resumo" className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
        {numeros.map((n) => (
          <Cartao key={n.rotulo} className="px-6 py-5">
            <p className="text-[13px] text-secundario">{n.rotulo}</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums tracking-[-0.02em]">{n.valor}</p>
            <p className="mt-0.5 text-[13px] text-secundario">{n.apoio}</p>
          </Cartao>
        ))}
      </section>

      {total === 0 ? (
        <Cartao className="px-6 py-6">
          <h2 className="text-[17px] font-semibold">Por onde começar</h2>
          <ol className="mt-3 flex list-decimal flex-col gap-1.5 pl-5 text-secundario">
            <li>
              Cadastre as{" "}
              <Link href="/admin/disciplinas" className="font-medium text-foco">
                disciplinas e seus assuntos
              </Link>
              .
            </li>
            <li>
              Se a questão veio de uma prova, cadastre{" "}
              <Link href="/admin/bancas" className="font-medium text-foco">
                a banca
              </Link>
              ,{" "}
              <Link href="/admin/orgaos" className="font-medium text-foco">
                o órgão
              </Link>{" "}
              e{" "}
              <Link href="/admin/provas" className="font-medium text-foco">
                a prova
              </Link>
              .
            </li>
            <li>
              Crie a{" "}
              <Link href="/admin/questoes/nova" className="font-medium text-foco">
                primeira questão
              </Link>
              . Questão inédita não precisa de prova.
            </li>
          </ol>
        </Cartao>
      ) : null}
    </div>
  );
}
