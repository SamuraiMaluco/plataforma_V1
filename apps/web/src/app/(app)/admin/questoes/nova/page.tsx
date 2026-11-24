import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoSecao } from "@/components/admin";
import { Cartao } from "@/components/ui";
import { exigirEquipe } from "@/lib/sessao";
import { EditorQuestao, QUESTAO_VAZIA } from "../editor-questao";
import { carregarOpcoes } from "../opcoes";

// Admin sempre lê dados frescos do banco: a página espera por eles (bloqueia de propósito).
export const instant = false;

export const metadata: Metadata = { title: "Nova questão" };

export default async function NovaQuestao() {
  // Layout e página rodam em paralelo: a checagem do layout não protege os dados daqui.
  await exigirEquipe();
  const opcoes = await carregarOpcoes();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link href="/admin/questoes" className="text-sm font-medium text-foco hover:text-foco-escuro">
          ← Todas as questões
        </Link>
        <div className="mt-2">
          <CabecalhoSecao titulo="Nova questão" />
        </div>
      </div>
      {opcoes.disciplinas.length === 0 ? (
        <Cartao className="px-6 py-6">
          <p className="font-semibold">Cadastre uma disciplina primeiro</p>
          <p className="mt-1 text-secundario">
            Toda questão pertence a uma disciplina.{" "}
            <Link href="/admin/disciplinas" className="font-medium text-foco">
              Ir para disciplinas
            </Link>
          </p>
        </Cartao>
      ) : (
        <EditorQuestao inicial={QUESTAO_VAZIA} opcoes={opcoes} />
      )}
    </div>
  );
}
