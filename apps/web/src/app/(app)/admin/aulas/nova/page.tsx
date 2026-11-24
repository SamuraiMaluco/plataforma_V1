import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirEquipe } from "@/lib/sessao";
import { carregarOpcoes } from "../../questoes/opcoes";
import { AULA_VAZIA, FormAula } from "../form-aula";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Nova aula" };

export default async function NovaAula() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const opcoes = await carregarOpcoes();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/aulas" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todas as aulas
        </Link>
        <div className="mt-2">
          <CabecalhoSecao titulo="Nova aula" descricao="Depois de criar, você pode anexar o PDF da aula." />
        </div>
      </div>
      {opcoes.disciplinas.length === 0 ? (
        <Cartao className="px-6 py-6">
          <p className="font-semibold">Cadastre uma disciplina primeiro</p>
          <p className="mt-1 text-secundario">
            Toda aula pertence a uma disciplina.{" "}
            <Link href="/admin/disciplinas" className="font-medium text-foco">
              Ir para disciplinas
            </Link>
          </p>
        </Cartao>
      ) : (
        <Cartao className="p-5 sm:p-6">
          <FormAula inicial={AULA_VAZIA} opcoes={opcoes} />
        </Cartao>
      )}
    </div>
  );
}
